from sqlalchemy import func
from sqlalchemy.orm import Query, Session

from app.models.variation_type import VariationOption, VariationType


class VariationTypeRepository:
    def __init__(self, db: Session, store_id: int):
        self.db = db
        self.store_id = store_id

    def _query(self) -> Query:
        # every read starts here, so a type of another store is never visible
        return self.db.query(VariationType).filter(VariationType.store_id == self.store_id)

    def _option_query(self) -> Query:
        # an option has no store of its own: it belongs to the store of its type
        return (
            self.db.query(VariationOption)
            .join(VariationType, VariationOption.type_id == VariationType.id)
            .filter(VariationType.store_id == self.store_id)
        )

    def create(self, variation_type: VariationType) -> VariationType:
        self.db.add(variation_type)
        self.db.commit()
        self.db.refresh(variation_type)
        return variation_type

    def list_all(self) -> list[VariationType]:
        return self._query().order_by(VariationType.id).all()

    def get_by_id(self, type_id: int) -> VariationType | None:
        return self._query().filter(VariationType.id == type_id).first()

    def get_by_name(self, name: str) -> VariationType | None:
        return self._query().filter(func.lower(VariationType.name) == name.lower()).first()

    def get_option(self, option_id: int) -> VariationOption | None:
        return self._option_query().filter(VariationOption.id == option_id).first()

    def get_options(self, option_ids: list[int]) -> list[VariationOption]:
        return self._option_query().filter(VariationOption.id.in_(option_ids)).all()

    def commit(self) -> None:
        self.db.commit()

    def refresh(self, instance) -> None:
        self.db.refresh(instance)

    def delete(self, variation_type: VariationType) -> None:
        self.db.delete(variation_type)
        self.db.commit()

    def delete_option(self, option: VariationOption) -> None:
        self.db.delete(option)
        self.db.commit()