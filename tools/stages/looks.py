"""How each place is developed: exposure and tint, haze, grain underfoot."""

# film: see develop.film. haze: colour, how much, from how many metres, full at.
# detail: the scan underfoot and how strong its grain is.
looks = {
    'spring': dict(
        film=dict(exposure=1.3, white=5.0, top=0.86, sat=1.06, tone=(1.03, 1.0, 0.95)),
        haze=((0.55, 0.62, 0.6), 0.5, 14, 80),
        detail=('acg_ground107', 1.1),
        perch=(-4.55, 0.02),
    ),
    'temple': dict(
        film=dict(exposure=1.22, white=5.0, top=0.85, sat=1.05, tone=(1.02, 1.0, 0.97)),
        haze=((0.74, 0.62, 0.5), 0.2, 40, 130),
        detail=('acg_ground107', 1.0),
        perch=(-4.55, 0.0),
    ),
    'apartment': dict(
        film=dict(exposure=2.6, white=6.0, top=0.84, sat=1.02),
        haze=((0.075, 0.08, 0.13), 0.35, 60, 180),
        detail=('acg_asphalt031', 0.8),
        perch=(-4.62, 0.05),
    ),
    'welfare': dict(
        film=dict(exposure=1.12, white=5.0, top=0.85, sat=1.05),
        haze=((0.62, 0.72, 0.82), 0.5, 40, 220),
        detail=('acg_asphalt031', 1.0),
        perch=(-4.6, 0.02),
    ),
}
