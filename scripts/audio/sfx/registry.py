"""Where sound definitions register themselves. Categories set how loud a sound sits in the mix (see build.py)."""
SOUNDS = {}


def sfx(name, cat, vary=0.03, db=0.0, takes=1):
    """
    vary: random pitch spread at playback (0 for anything with a tune in it).
    db:   offset from the category's loudness.
    takes: how many alternates to render; the function receives the take number and the engine rotates through them.
    """
    def wrap(fn):
        if name in SOUNDS:
            raise ValueError(f'{name} is defined twice')
        SOUNDS[name] = dict(fn=fn, cat=cat, vary=vary, db=db, takes=takes)
        return fn
    return wrap
