from collections import defaultdict
from decimal import Decimal

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.customer import Customer
from app.models.sale import Sale, SaleStatus
from app.models.store import LoyaltyMode, Store

from app.repositories.customer import CustomerRepository
from app.repositories.sale import SaleRepository
from app.repositories.store import StoreRepository

from app.schemas.customer import CustomerCreate, CustomerUpdate


class CustomerService:

    def __init__(self, db: Session, store_id: int):
        self.db = db
        self.store_id = store_id
        self.repository = CustomerRepository(db, store_id)
        self.sale_repository = SaleRepository(db, store_id)
        self.store_repository = StoreRepository(db)

    def find_or_create(self, name: str | None, phone: str | None) -> Customer | None:
        """The customer a sale belongs to; None for an anonymous sale."""
        if phone:
            existing = self.repository.get_by_phone(phone)

            # a know phone keeps the name already registered
            if existing:
                return existing

            return self.repository.create(
                Customer(name=name or phone, phone=phone, store_id=self.store_id)
            )

        if name:
            existing = self.repository.get_by_name_without_phone(name)

            if existing:
                return existing

            return self.repository.create(Customer(name=name, store_id=self.store_id))

        return None

    def for_sale(self, customer_id: int | None, name: str | None, phone: str | None) -> Customer | None:
        """A registered customer (by id) wins; otherwise name/phone are looked up"""
        if customer_id is not None:
            return self._get(customer_id)

        return self.find_or_create(name, phone)

    def create(self, data: CustomerCreate) -> dict:
        self._check_unique(data.name, data.phone, None)

        customer = self.repository.create(
            Customer(
                name=data.name, phone=data.phone, notes=data.notes, store_id=self.store_id
            )
        )

        self.db.commit()
        self.db.refresh(customer)

        return self._with_stats(customer, [], self._store())

    def list_all(self) -> list[dict]:
        sales_by_customer: dict[int, list[Sale]] = defaultdict(list)

        for sale in self.sale_repository.list_with_customer():
            sales_by_customer[sale.customer_id].append(sale)

        store = self._store()

        return [
            self._with_stats(customer, sales_by_customer[customer.id], store)
            for customer in self.repository.list_all()
        ]

    def get(self, customer_id: int) -> dict:
        customer = self._get(customer_id)
        sales = self.sale_repository.list_by_customer(customer_id)

        return {**self._with_stats(customer, sales, self._store()), "sales": sales}

    def update(self, customer_id: int, data: CustomerUpdate) -> dict:
        customer = self._get(customer_id)

        self._check_unique(data.name, data.phone, customer.id)

        customer.name = data.name
        customer.phone = data.phone
        customer.notes = data.notes

        self.db.commit()

        return self.get(customer_id)

    def delete(self, customer_id: int) -> None:
        customer = self._get(customer_id)

        # the sales keep pointing to the customer: deleting would erase their history
        if self.repository.count_sales(customer_id):
            raise ValueError("The customer has sales and cannot be deleted.")

        self.repository.delete(customer)
        self.db.commit()

    def _get(self, customer_id: int) -> Customer:
        customer = self.repository.get_by_id(customer_id)

        if not customer:
            raise ValueError("Customer not found.")

        return customer

    def _check_unique(self, name: str, phone: str | None, customer_id: int | None) -> None:
        # same rule as find_or_create: the phone identifies; without it, the name does
        if phone:
            existing = self.repository.get_by_phone(phone)
        else:
            existing = self.repository.get_by_name_without_phone(name)

        if existing and existing.id != customer_id:
            raise ValueError("Customer already registered.")

    def redeem_loyalty(self, customer_id: int) -> dict:
        """The owner gave the benefit: the count starts again from zero."""
        self.use_loyalty(self._get(customer_id))
        self.db.commit()

        return self.get(customer_id)

    def use_loyalty(self, customer: Customer) -> None:
        """Marks the benefit as used (no commit: a sale can do it in its own transaction)."""
        sales = self.sale_repository.list_by_customer(customer.id)

        progress = self._loyalty_progress(customer, self._purchases(sales), self._store())

        if progress is None:
            raise ValueError("The loyalty program is turned off.")

        if not progress["eligible"]:
            raise ValueError("The customer has not reached the goal yet.")

        # the database clock, the same one that stamps every sale: a sale made in the same
        # transaction has the very same time, so the discounted sale does not count again
        customer.loyalty_reset_at = func.now()

    def _store(self) -> Store:
        return self.store_repository.get_by_id(self.store_id)

    def _purchases(self, sales: list[Sale]) -> list[Sale]:
        # a sale with only gifts is not a purchase; canceled sales do not count
        return [
            sale
            for sale in sales
            if sale.status == SaleStatus.COMPLETED and sale.total > 0
        ]

    def _loyalty_progress(
            self, customer: Customer, purchases: list[Sale], store: Store
    ) -> dict | None:
        if not store.loyalty_enabled:
            return None

        since = customer.loyalty_reset_at
        counted = [sale for sale in purchases if since is None or sale.created_at > since]

        if store.loyalty_mode == LoyaltyMode.PURCHASES:
            current = Decimal(len(counted))
        else:
            current = sum((sale.total for sale in counted), Decimal(0))

        return {
            "mode": store.loyalty_mode,
            "current": current,
            "threshold": store.loyalty_threshold,
            "percent": store.loyalty_percent,
            "eligible": current >= store.loyalty_threshold,
        }

    def _with_stats(self, customer: Customer, sales: list[Sale], store: Store) -> dict:
        completed = [sale for sale in sales if sale.status == SaleStatus.COMPLETED]
        # a sale with only gifts is not a purchase
        purchases = self._purchases(sales)

        return {
            "id": customer.id,
            "name": customer.name,
            "phone": customer.phone,
            "notes": customer.notes,
            "purchases": len(purchases),
            "total_spent": sum((sale.total for sale in purchases), Decimal(0)),
            "last_purchase_at": max((sale.created_at for sale in purchases), default=None),
            "open_balance": sum((sale.balance for sale in completed if sale.balance > 0), Decimal(0)),
            "loyalty": self._loyalty_progress(customer, purchases, store),
        }