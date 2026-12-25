"""Neighbours: whole people in one light mesh each, on the same skeleton as the band."""
import numpy as np

import cast
from cast import beard_part, hair_part, head, jacket_part, join, legs_part, tee_part
from people import BUILDS
import props

# name, build, face, hair, beard, coat, beanie
WHO = [
    ("ann", "slim", "a", "bob", False, True, False),
    ("bob", "broad", "b", "crop", True, True, False),
    ("cat", "curvy", "c", "curls", False, False, False),
    ("dan", "slim", "d", "quiff", False, False, False),
    ("eve", "slim", "c", "long", False, True, False),
    ("fin", "broad", "d", "crop", False, True, True),
    ("gia", "curvy", "a", "bun", False, False, False),
    ("hal", "slim", "b", "afro", False, False, False),
]


def person(k, build, face, hair, beard, coat, hat):
    n = lambda t: max(24, int(t * k))
    cast.BUDGET = 0.16 * k
    b = BUILDS[build]
    top = jacket_part(b, n(300)) if coat else tee_part(b, n(230))
    return join(
        head(face, n(230)),
        props.beanie() if hat and k > 0.7 else hair_part(hair, n(150)),
        beard_part(n(70)) if beard else None,
        top,
        legs_part(b, n(230)),
    )


def parts(weight):
    k = 0.42 if weight == "lean" else 0.85
    return {who: person(k, *rest) for who, *rest in WHO}
