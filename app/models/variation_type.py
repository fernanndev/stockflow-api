from sqlalchemy import Column, ForeignKey, String, Table, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.base_model import BaseModel

# Which options make up each variation (for example "G" + "Preta"): one row per option.
# When a variation is deleted, its rows here go away with it.
variation_option_links = Table(
    "variation_option_links",
    Base.metadata,
    Column("variation_id", ForeignKey("variations.id", ondelete="CASCADE"), primary_key=True),
    Column("option_id", ForeignKey("variation_options.id"), primary_key=True),
)


class VariationType(BaseModel):
    __tablename__ = "variation_types"
    # the same type can exist in two stores, but only once inside one store
    __table_args__ = (UniqueConstraint("store_id", "name", name="uq_variation_types_store_name"),)

    name: Mapped[str] = mapped_column(String(50))

    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)

    options: Mapped[list["VariationOption"]] = relationship(
        back_populates="type",
        cascade="all, delete-orphan",
        order_by="VariationOption.position, VariationOption.id",
    )

    @property
    def usage_count(self) -> int:
        # how many variations use any option of this type
        return sum(option.usage_count for option in self.options)


class VariationOption(BaseModel):
    __tablename__ = "variation_options"
    __table_args__ = (UniqueConstraint("type_id", "name", name="uq_variation_options_type_name"),)

    name: Mapped[str] = mapped_column(String(50))

    # the order the options appear on the screen (the user can reorder them)
    position: Mapped[int] = mapped_column(default=0)

    type_id: Mapped[int] = mapped_column(ForeignKey("variation_types.id"), index=True)
    type: Mapped["VariationType"] = relationship(back_populates="options")

    variations: Mapped[list["Variation"]] = relationship(
        secondary="variation_option_links", back_populates="options"
    )

    @property
    def type_name(self) -> str:
        return self.type.name

    @property
    def usage_count(self) -> int:
        return len(self.variations)