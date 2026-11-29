from sqlalchemy.orm import Session

from app.models.variation_type import VariationOption, VariationType
from app.repositories.variation_type import VariationTypeRepository
from app.schemas.variation_type import (
    OptionCreate,
    OptionOrder,
    OptionUpdate,
    VariationTypeCreate,
    VariationTypeUpdate,
)
from app.services.variation_naming import build_variation_name


class VariationTypeService:

    def __init__(self, db: Session, store_id: int):
        self.store_id = store_id
        self.repository = VariationTypeRepository(db, store_id)

    def list_all(self) -> list[VariationType]:
        return self.repository.list_all()

    def create(self, data: VariationTypeCreate) -> VariationType:
        if self.repository.get_by_name(data.name):
            raise ValueError("Variation type already registered.")

        names = [name.lower() for name in data.options]

        if len(names) != len(set(names)):
            raise ValueError("The same option was informed twice.")

        variation_type = VariationType(
            name=data.name,
            store_id=self.store_id,
            options=[VariationOption(name=name, position=index) for index, name in enumerate(data.options)],
        )

        return self.repository.create(variation_type)

    def update(self, type_id: int, data: VariationTypeUpdate) -> VariationType:
        variation_type = self._get_type(type_id)

        existing = self.repository.get_by_name(data.name)

        if existing and existing.id != type_id:
            raise ValueError("Variation type already registered.")

        variation_type.name = data.name
        self.repository.commit()
        self.repository.refresh(variation_type)

        return variation_type

    def delete(self, type_id: int) -> None:
        variation_type = self._get_type(type_id)

        if variation_type.usage_count > 0:
            raise ValueError("This type is used by variations and cannot be deleted.")

        self.repository.delete(variation_type)

    def add_option(self, type_id: int, data: OptionCreate) -> VariationOption:
        variation_type = self._get_type(type_id)

        self._ensure_option_name_is_free(variation_type, data.name)

        # goes to the end of the list
        position = max((option.position for option in variation_type.options), default=-1) + 1
        option = VariationOption(name=data.name, position=position, type_id=variation_type.id)

        variation_type.options.append(option)
        self.repository.commit()
        self.repository.refresh(option)

        return option

    def rename_option(self, option_id: int, data: OptionUpdate) -> VariationOption:
        option = self._get_option(option_id)

        self._ensure_option_name_is_free(option.type, data.name, ignore_id=option_id)

        option.name = data.name

        # the name of a variation is made from its options: keep them in step
        for variation in option.variations:
            new_name = build_variation_name(variation.options)
            clash = next(
                (
                    other
                    for other in variation.product.variations
                    if other.id != variation.id and other.name.lower() == new_name.lower()
                ),
                None,
            )

            if clash:
                raise ValueError(
                    f'"{variation.product.name}" already has a variation called "{new_name}".'
                )

            variation.name = new_name

        self.repository.commit()
        self.repository.refresh(option)

        return option

    def delete_option(self, option_id: int) -> None:
        option = self._get_option(option_id)

        if option.usage_count > 0:
            raise ValueError("This option is used by variations and cannot be deleted.")

        self.repository.delete_option(option)

    def reorder_options(self, type_id: int, data: OptionOrder) -> VariationType:
        variation_type = self._get_type(type_id)
        current = {option.id: option for option in variation_type.options}

        if sorted(data.option_ids) != sorted(current):
            raise ValueError("The list must contain every option of the type, once each.")

        for position, option_id in enumerate(data.option_ids):
            current[option_id].position = position

        self.repository.commit()
        self.repository.refresh(variation_type)

        return variation_type

    def _get_type(self, type_id: int) -> VariationType:
        variation_type = self.repository.get_by_id(type_id)

        if not variation_type:
            raise ValueError("Variation type not found.")

        return variation_type

    def _get_option(self, option_id: int) -> VariationOption:
        option = self.repository.get_option(option_id)

        if not option:
            raise ValueError("Option not found.")

        return option

    @staticmethod
    def _ensure_option_name_is_free(
        variation_type: VariationType, name: str, ignore_id: int | None = None
    ) -> None:
        for option in variation_type.options:
            if option.id != ignore_id and option.name.lower() == name.lower():
                raise ValueError("This type already has an option with that name.")