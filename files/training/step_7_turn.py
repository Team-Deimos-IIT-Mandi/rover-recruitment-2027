"""Step 7: how far does the rover have to turn? An AI could have written this. Is it right?"""


def how_far(now, goal):
    """Degrees from direction `now` to direction `goal`. Plus is left, minus is right."""
    return goal - now


# Each test: where the rover looks, where it should look, and the answer that we expect.
tests = [
    [0, 90, 90],
    [90, 0, -90],
    [30, 50, 20],
]

for now, goal, expected in tests:
    answer = how_far(now, goal)
    if answer == expected:
        print('from', now, 'to', goal, ':', answer, 'is right')
    else:
        print('from', now, 'to', goal, ':', answer, 'is WRONG, it should be', expected)
