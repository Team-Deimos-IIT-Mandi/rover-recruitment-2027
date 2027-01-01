"""Step 5: a whole picture in 20 bytes. Needs: pip install pillow"""

from PIL import Image, ImageDraw

COLOURS = ['black', 'white', 'grey', 'red', 'green', 'blue', 'yellow']

# Each circle is four numbers: x, y, size, colour. 0, 0 is the top left corner, and the
# picture is 200 wide and 120 high. Colour 3 is COLOURS[3], so red. Change these numbers!
circles = [
    [40, 80, 25, 2],
    [100, 90, 15, 2],
    [160, 70, 35, 2],
    [125, 30, 8, 3],
    [180, 15, 12, 6],
]


def encode(circles):
    """On the rover: put all the numbers in a row and turn them into bytes."""
    numbers = []
    for circle in circles:
        for number in circle:
            numbers.append(number)
    return bytes(numbers)  # a byte holds a whole number from 0 to 255


def decode(data):
    """On Earth: take four bytes at a time and draw a circle with them."""
    picture = Image.new('RGB', (200, 120), 'black')
    pen = ImageDraw.Draw(picture)
    for start in range(0, len(data), 4):
        x = data[start]
        y = data[start + 1]
        size = data[start + 2]
        colour = COLOURS[data[start + 3]]
        pen.ellipse([x - size, y - size, x + size, y + size], fill=colour)
    return picture


packet = encode(circles)
print('The packet has', len(packet), 'bytes:', list(packet))
picture = decode(packet)
picture.resize((1000, 600)).save('picture.png')
print('Now open picture.png')

# A picture is a table of numbers, too: every pixel has red, green and blue from 0 to 255.
red, green, blue = picture.getpixel((125, 30))
print('The pixel at 125, 30 has red', red, 'green', green, 'blue', blue)
