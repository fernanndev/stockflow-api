from app.models.variation_type import VariationOption

SEPARATOR = " / "

# the name column of a variation holds 100 characters
MAX_NAME_LENGTH = 100


def build_variation_name(options: list[VariationOption]) -> str:
    """The label of a variation made of options: "G / Preta".

    The options are always joined in the order the types were created, so the same
    combination always gets the same name, whatever order the screen sent it in.
    """
    name = SEPARATOR.join(option.name for option in sorted(options, key=lambda o: o.type_id))

    if len(name) > MAX_NAME_LENGTH:
        raise ValueError("The combination name is too long.")

        return name