from sqlalchemy.orm import Session
from typing import BinaryIO

from app.core.storage import delete_image, save_image

from app.models.lot import Lot
from app.models.product import Product
from app.models.variation import Variation

from app.repositories.category import CategoryRepository
from app.repositories.product import ProductRepository

from app.schemas.product import ProductCreate, ProductUpdate

from app.services.variation_service import VariationService

DEFAULT_VARIATION_NAME = "Padrão"


class ProductService:

    def __init__(self, db: Session, store_id: int):
        self.store_id = store_id
        self.repository = ProductRepository(db, store_id)
        # a product can only use a category of its own store
        self.category_repository = CategoryRepository(db, store_id)
        self.variation_service = VariationService(db, store_id)

    @staticmethod
    def _check_card_price(price: float, card_price: float | None) -> None:
        if card_price is not None and card_price < price:
            raise ValueError("The card price cannot be lower than the cash price.")

    def create(self, data: ProductCreate) -> Product:
        self._check_card_price(data.price, data.card_price)
        category = self.category_repository.get_by_id(data.category_id)

        if not category:
            raise ValueError("Category not found.")

        product = Product(
            name=data.name,
            description=data.description,
            price=data.price,
            minimum_stock=data.minimum_stock,
            size=data.size,
            cost_price=data.cost_price,
            card_price=data.card_price,
            category_id=data.category_id,
            store_id=self.store_id,
        )

        self.variation_service.ensure_barcode_is_free(data.barcode)

        # Every product has at least one variation; the initial stock is its first lot.
        variation = Variation(
            name=DEFAULT_VARIATION_NAME, barcode=data.barcode, store_id=self.store_id
        )

        if data.stock_quantity > 0:
            variation.lots.append(Lot(quantity=data.stock_quantity, expiration_date=data.expiration_date))

        product.variations.append(variation)

        return self.repository.create(product)

    def list_all(self) -> list[Product]:
        return self.repository.list_all()

    def update(self, product_id: int, data: ProductUpdate) -> Product:
        self._check_card_price(data.price, data.card_price)
        product = self.repository.get_by_id(product_id)

        if not product:
            raise ValueError("Product not found.")

        category = self.category_repository.get_by_id(data.category_id)

        if not category:
            raise ValueError("Category not found.")

        if "barcode" in data.model_fields_set:
            if len(product.variations) != 1:
                raise ValueError("This product has several variations: set the barcode on each one.")

            variation = product.variations[0]
            self.variation_service.ensure_barcode_is_free(data.barcode, ignore_id=variation.id)
            variation.barcode = data.barcode

        product.name = data.name
        product.description = data.description
        product.price = data.price
        product.cost_price = data.cost_price
        product.card_price = data.card_price
        product.minimum_stock = data.minimum_stock
        product.size = data.size
        product.category_id = data.category_id

        return self.repository.update(product)

    def delete(self, product_id: int) -> None:
        product = self.repository.get_by_id(product_id)

        if not product:
            raise ValueError("Product not found.")

        image_filename = product.image_path
        self.repository.delete(product)
        delete_image(image_filename)

    def set_image(self, product_id: int, file: BinaryIO) -> Product:
        product = self.repository.get_by_id(product_id)

        if not product:
            raise ValueError("Product not found.")

        new_filename = save_image(file)
        old_filename = product.image_path

        product.image_path = new_filename
        updated = self.repository.update(product)

        delete_image(old_filename)

        return updated

    def remove_image(self, product_id: int) -> Product:
        product = self.repository.get_by_id(product_id)

        if not product:
            raise ValueError("Product not found.")

        old_filename = product.image_path
        product.image_path = None
        updated = self.repository.update(product)

        delete_image(old_filename)

        return updated
        