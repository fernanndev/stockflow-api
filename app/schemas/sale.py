from datetime import datetime

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.sale import PaymentMethod, SaleStatus


class SaleItemCreate(BaseModel):
    # empty = an item that is not registered ("item avulso"): the name tells later what was sold
    product_id: int | None = None
    variation_id: int | None = None
    quantity: int = Field(gt=0)
    # empty = the product price; a gift always uses the product price
    unit_price: float | None = Field(default=None, ge=0)
    is_gift: bool = False

    # only for an unregistered item
    name: str | None = Field(default=None, max_length=150)
    unit_cost: float | None = Field(default=None, ge=0)
    # also register it as a product (stock 0), so the next sale can use it
    register_as_product: bool = False
    category_id: int | None = None

    model_config = {"str_strip_whitespace": True}

    @model_validator(mode="after")
    def check_unregistered_item(self):
        if self.product_id is not None:
            if self.name or self.unit_cost is not None or self.register_as_product:
                raise ValueError("Name, cost and registration are only for an unregistered item.")

            return self

        if not self.name:
            raise ValueError("An unregistered item needs a name.")

        if self.unit_price is None:
            raise ValueError("An unregistered item needs a price.")

        if self.is_gift:
            raise ValueError("An unregistered item cannot be a gift.")

        if self.register_as_product and self.category_id is None:
            raise ValueError("To register the item as a product, give a category.")

        return self


class SalePackagingCreate(BaseModel):
    packaging_id: int
    quantity: int = Field(gt=0)


class SalePaymentCreate(BaseModel):
    amount: float = Field(gt=0)
    method: PaymentMethod


class SaleCreate(BaseModel):
    customer_id: int | None = None
    customer_name: str | None = Field(default=None, max_length=150)
    customer_phone: str | None = Field(default=None, max_length=30)
    items: list[SaleItemCreate] = Field(min_length=1)
    packagings: list[SalePackagingCreate] = []
    payments: list[SalePaymentCreate] = []

    # a discount on the whole sale, in % of the items or in R$ (one of them, or none)
    discount_percent: float | None = Field(default=None, gt=0, le=100)
    discount_amount: float | None = Field(default=None, gt=0)
    # the discount is the customer's loyalty benefit: the loyalty count starts again
    use_loyalty: bool = False

    model_config = {"str_strip_whitespace": True}

    @model_validator(mode="after")
    def one_kind_of_discount(self):
        if self.discount_percent is not None and self.discount_amount is not None:
            raise ValueError("Use the discount in % or in R$, not both.")

        return self

    @field_validator("customer_name")
    @classmethod
    def blank_customer_is_none(cls, value: str | None) -> str | None:
        return value or None

    @field_validator("customer_phone")
    @classmethod
    def keep_only_phone_digit(cls, value: str | None) -> str | None:
        if not value:
            return None

        digits = "".join(char for char in value if char.isdigit())

        # DDD + number (10-11 digits), with or without the country code 55
        if not 10 <= len(digits) <= 13:
            raise ValueError("Invalid phone number.")

        return digits


class SaleItemResponse(BaseModel):
    id: int
    product_id: int | None
    variation_id: int | None
    product_name: str
    variation_name: str
    quantity: int
    unit_price: float
    unit_cost: float | None
    is_gift: bool

    model_config = {"from_attributes": True}


class SalePackagingResponse(BaseModel):
    id: int
    packaging_id: int | None
    packaging_name: str
    quantity: int
    unit_cost: float

    model_config = {"from_attributes": True}


class SalePaymentResponse(BaseModel):
    id: int
    amount: float
    method: PaymentMethod
    created_at: datetime

    model_config = {"from_attributes": True}


class SaleResponse(BaseModel):
    id: int
    created_at: datetime
    customer_name: str | None
    customer_phone: str | None
    status: SaleStatus
    canceled_at: datetime | None
    items: list[SaleItemResponse] 
    packagings: list[SalePackagingResponse]
    payments: list[SalePaymentResponse]
    # the items before the discount; total = subtotal - discount
    subtotal: float
    discount: float
    total: float
    paid_amount: float
    balance: float

    model_config = {"from_attributes": True}


class SaleListResponse(BaseModel):
    sales: list[SaleResponse]
    # canceled sales are not counted in the totals
    total_sold: float
    total_paid: float
    total_open: float


class OpenCreditSaleResponse(BaseModel):
    id: int
    created_at: datetime
    total: float
    paid_amount: float
    balance: float

    model_config = {"from_attributes": True}


class CustomerDebtResponse(BaseModel):
    customer_name: str
    customer_phone: str | None
    balance: float
    sales: list[OpenCreditSaleResponse]