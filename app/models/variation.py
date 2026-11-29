from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base_model import BaseModel

class Variation(BaseModel):
    __tablename__ = "variations"
    __table_args__ = (
        UniqueConstraint("product_id", "name"),
        # the code is unique inside one store; NULL (no barcode) can repeat
        UniqueConstraint("store_id", "barcode", name="uq_variations_store_barcode"),
    )

    name: Mapped[str] = mapped_column(String(100))

    # the code printed on the package (EAN, UPC...) Each flavor/size has its own
    barcode: Mapped[str | None] = mapped_column(String(50))

    # same store as the product; kept here so the barcode can be unique per store
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)

    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"))
    product: Mapped["Product"] = relationship(back_populates="variations")
    lots: Mapped[list["Lot"]] = relationship(back_populates="variation", cascade="all, delete-orphan")
    movements: Mapped[list["StockMovement"]] = relationship(back_populates="variation", cascade="all, delete-orphan")
    # the options that make up this variation (Tamanho G + Cor Preta); empty for old,
    # free-text variations
    options: Mapped[list["VariationOption"]] = relationship(
        secondary="variation_option_links", back_populates="variations"
    )

    @property
    def stock_quantity(self) -> int:
        return sum(lot.quantity for lot in self.lots)