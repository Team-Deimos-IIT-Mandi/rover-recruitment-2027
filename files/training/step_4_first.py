"""Step 4: five water tanks, and each one starts to leak. In which second did it begin?"""

import csv

from draw import draw

TRUTH = {'T1': 31, 'T2': 44, 'T3': 25, 'T4': 38, 'T5': 47}  # only for checking, don't use it above


def when(levels):
    """Return the second in which the leak began. `levels` is a list with one number per second."""
    for s in range(1, len(levels) - 3):
        if levels[s - 1] - levels[s] > 0.7:  # much less water than one second ago
            return s
    return 0


# One file holds all five tanks, so we sort the lines into five lists.
tanks = {}
with open('tanks.csv', newline='') as file:
    for row in csv.DictReader(file):
        name = row['tank']
        if name not in tanks:
            tanks[name] = []
        tanks[name].append(float(row['level']))

draw(tanks)

right = 0
for name in tanks:
    guess = when(tanks[name])
    if abs(guess - TRUTH[name]) <= 2:
        right = right + 1
        print(name, 'began at', guess, ': right')
    else:
        print(name, 'began at', guess, ': wrong')
print(right, 'of', len(tanks), 'right')
