"""Pictures without learning Pillow: six small functions. You may use, change and hand in this file.

    from easy_picture import colour_at, draw_box, draw_circle, make_smaller, new_picture, open_picture

Everywhere, x counts from the left and y from the TOP. A photo is 1280 wide and 720 high.
A colour is a name such as 'red', or three numbers from 0 to 255: (red, green, blue).
"""

from PIL import Image, ImageDraw


def open_picture(file):
    """Open a photo: open_picture('photos/album_1/photo_05.jpg')"""
    return Image.open(file).convert('RGB')


def make_smaller(picture, width, height):
    """Return a small copy. Each of its pixels is the average of a whole piece of the big one."""
    return picture.resize((width, height), Image.BOX)


def colour_at(picture, x, y):
    """Return the three numbers of one pixel: red, green, blue = colour_at(picture, 10, 20)"""
    return picture.getpixel((x, y))


def new_picture(width, height, colour):
    """Return an empty picture in one colour."""
    return Image.new('RGB', (width, height), colour)


def draw_circle(picture, x, y, size, colour):
    """Draw a circle. Its middle is at x, y, and `size` is from the middle to the edge."""
    ImageDraw.Draw(picture).ellipse([x - size, y - size, x + size, y + size], fill=colour)


def draw_box(picture, left, top, width, height, colour):
    """Draw a filled box. Its top left corner is at left, top."""
    ImageDraw.Draw(picture).rectangle([left, top, left + width - 1, top + height - 1], fill=colour)
