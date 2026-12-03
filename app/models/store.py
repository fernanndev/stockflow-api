import enum

from sqlalchemy import Boolean, Enum, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base_model import BaseModel


class LoyaltyMode(str, enum.Enum):
    PURCHASES = "purchases" # counts the customer's completed purchases
    AMOUNT = "amount"       # adds up how much the customer spent


class Store(BaseModel):
    """One store: its name, logo and colors. Business data will belong to a store."""

    __tablename__ = "stores"

    name: Mapped[str] = mapped_column(String(100), default="Minha loja")

    # "#rrggbb"; the defaults are the colors the system already had
    primary_color: Mapped[str] = mapped_column(String(7), default="#0f766e")
    background_color: Mapped[str] = mapped_column(String(7), default="#f8fafc")
    surface_color: Mapped[str] = mapped_column(String(7), default="#ffffff")

    logo_path: Mapped[str | None] = mapped_column(String(255))

    # loyalty rules (the owners edit them): a suggestion only, the seller confirms
    loyalty_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    loyalty_mode: Mapped[LoyaltyMode] = mapped_column(
        Enum(LoyaltyMode, native_enum=False, length=20), default=LoyaltyMode.PURCHASES
    )
    # number of purchases or amount in R$, depending on the mode
    loyalty_threshold: Mapped[float] = mapped_column(Numeric(10, 2), default=10)
    loyalty_percent: Mapped[float] = mapped_column(Numeric(5, 2), default=10)

    @property
    def logo_url(self) -> str | None:
        if self.logo_path is None:
            return None
        return f"/uploads/{self.logo_path}"