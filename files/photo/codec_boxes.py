"""Halfway there: this codec sends no photo. It looks for rocks and things, and sends where they are.

    python try_it.py --codec codec_boxes.py

It cuts the ground into 24 x 10 boxes and numbers them from 0 to 239, so each box fits into one byte.
It works, but it's far from good. Find out where it's wrong, and make it better! If you hand it in,
call it codec.py and put easy_picture.py beside it.
"""

from easy_picture import colour_at, draw_box, make_smaller, new_picture

COLUMNS, ROWS, SKY = 24, 10, 4  # the first 4 rows of the small picture are only sky
COLOURS = ['royalblue', 'green', 'red']


def what_is(red, green, blue):
    """Return 'rock', 0, 1 or 2 (a thing in one of the COLOURS), or None for ground and sky."""
    if red > 185 and blue > 185:
        return None  # bright: sky
    if blue > red + 12:
        return 0
    if green > red + 5:
        return 1
    if red > 130 and green < 60:
        return 2
    if red < 105 and red - blue < 52:
        return 'rock'  # dark, and not very red
    return None


def encode(photos, limit):
    """On the rover: for each photo, how many boxes have rocks and which ones, then the same for things."""
    most = limit // len(photos) - 3  # so many boxes fit for one photo
    data = []
    for photo in photos:
        small = make_smaller(photo, COLUMNS, 18)
        rocks, things, colours = [], [], [0]
        for row in range(ROWS):
            for column in range(COLUMNS):
                red, green, blue = colour_at(small, column, row + SKY)
                found = what_is(red, green, blue)
                number = row * COLUMNS + column
                if found == 'rock':
                    rocks.append(number)
                elif found is not None:
                    things.append(number)
                    colours.append(found)
        things = things[:most]
        rocks = rocks[: most - len(things)]
        colour = max(colours, key=colours.count)  # the one that we saw most often
        data = data + [len(rocks)] + rocks + [len(things), colour] + things
    return bytes(data)


def decode(data):
    """On Earth: read the numbers in the same order, and draw a box for each of them."""
    pictures = []
    place = 0  # the next byte to read
    while place < len(data):
        picture = new_picture(1280, 720, 'lightblue')
        draw_box(picture, 0, 260, 1280, 460, 'peru')

        count = data[place]
        rocks = data[place + 1 : place + 1 + count]
        place = place + 1 + count
        count, colour = data[place], data[place + 1]
        things = data[place + 2 : place + 2 + count]
        place = place + 2 + count

        for boxes, paint in ((rocks, 'black'), (things, COLOURS[colour])):
            for number in boxes:
                column, row = number % COLUMNS, number // COLUMNS
                draw_box(picture, column * 1280 // COLUMNS, (row + SKY) * 40, 54, 40, paint)
        pictures.append(picture)
    return pictures
