"""All the Pillow that you need to begin with: six commands. Needs: pip install pillow"""

from PIL import Image, ImageDraw

# 1. Open a photo.
photo = Image.open('photos/album_1/photo_05.jpg').convert('RGB')
print('The photo is', photo.width, 'wide and', photo.height, 'high')

# 2. Make a small copy. Now it has only 24 x 18 pixels.
small = photo.resize((24, 18))

# 3. Read the colour of one pixel: x from the left, y from the top. Each number is 0 to 255.
red, green, blue = small.getpixel((4, 6))
print('This pixel has red', red, 'green', green, 'blue', blue)

# 4. Make a new, empty picture.
picture = Image.new('RGB', (1280, 720), 'white')

# 5. Draw on it. A shape needs two corners: left, top, right, bottom.
pen = ImageDraw.Draw(picture)
pen.rectangle([0, 270, 1280, 720], fill='peru')
pen.ellipse([900, 300, 1000, 400], fill='dimgrey')
pen.rectangle([160, 255, 290, 310], fill=(red, green, blue))

# 6. Save it.
picture.save('picture.png')
print('Now open picture.png')
