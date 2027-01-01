"""Step 3: three thermometers on one rover. One of them breaks. Which one, and when?"""

import csv

from draw import draw

LIMIT = 0.5  # degrees. Change this number!

# Read the file. Every line becomes a dictionary such as {'second': '0', 'front': '20.1', ...}
front = []
middle = []
back = []
with open('thermometers.csv', newline='') as file:
    for row in csv.DictReader(file):
        front.append(float(row['front']))  # the file holds text, float() makes a number
        middle.append(float(row['middle']))
        back.append(float(row['back']))

draw({'front': front, 'middle': middle, 'back': back})

# In every second, compare each thermometer with what is typical for all three.
for second in range(len(front)):
    values = {'front': front[second], 'middle': middle[second], 'back': back[second]}
    typical = sum(values.values()) / 3  # the average
    for name in values:
        if abs(values[name] - typical) > LIMIT:
            print('second', second, ':', name, 'looks wrong')
