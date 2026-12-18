#!/usr/bin/env python3
"""Bake the distant overview from the same OSM cells used for 3D close-ups.
Requires Pillow in the authoring environment only. App builds use the saved WebPs.
Re-run after scripts/import-islington-geography.py. North is image top.
"""
from PIL import Image,ImageDraw
import json,sys
from pathlib import Path
PHONE_WIDTH=2048
m=json.load(open('src/data/islington-geography.json'));west,south,east,north=m['bbox'];minx=(west+.115)*6900;maxx=(east+.115)*6900;minz=-(north-51.549)*11100;maxz=-(south-51.549)*11100
W=4096;H=round(W*(maxz-minz)/(maxx-minx));im=Image.new('RGB',(W,H),'#a9b69b');d=ImageDraw.Draw(im)
def pts(p):return [((x-minx)/(maxx-minx)*W,(z-minz)/(maxz-minz)*H) for x,z in p]
cells=[json.load(open('public/'+c['url'])) for c in m['cells']]
pilot=json.load(open('src/scene/highbury-pilot.json'));pilot_ids=set(pilot['buildingIds'])
for c in cells:
 for f in c['parks']:d.polygon(pts(f['points']),fill='#839c68')
 for f in c['water']:d.polygon(pts(f['points']),fill='#769e9b')
for c in cells:
 for f in c['roads']:
  walking=f['kind'] in ['footway','path','pedestrian','steps','cycleway'];w=.18 if walking else .75 if f['kind'] in ['primary','secondary','tertiary','trunk'] else .42
  d.line(pts(f['points']),fill='#c9c4b2',width=max(1,round((w+.24)/(maxx-minx)*W)))
  if not walking:d.line(pts(f['points']),fill='#818b82',width=max(1,round(w/(maxx-minx)*W)))
 for f in c['railways']:d.line(pts(f['points']),fill='#73817a',width=max(1,round(.18/(maxx-minx)*W)))
paint=['#bca58c','#c9b79d','#b69e86','#c1b297'];roofs=['#7b8880','#8a9286','#7b8985','#92998c']
for c in cells:
 for f in c['buildings']:
  p=pts(f['points']);offset=[(x+2,z+3) for x,z in p];d.polygon(offset,fill='#899582')
  is_pilot=f['id'] in pilot_ids
  d.polygon(p,fill=pilot['roof'] if is_pilot else roofs[abs(f['id'])%4],outline=pilot['brick'] if is_pilot else paint[abs(f['id'])%4])
  for hole in f.get('holes',[]):d.polygon(pts(hole),fill='#a9b69b')
for c in cells:
 for f in c['trees']:
  x,z=pts(f['points'])[0];d.ellipse((x-2,z-2,x+2,z+2),fill='#65804e')
for f in m['courts']:d.polygon(pts(f['points']),fill='#4e8b86',outline='#dce4d1')
# A bounded architecture pilot must not silently refresh unrelated older map
# pixels. Full source imports still use the normal complete bake above.
if '--highbury-pilot-only' in sys.argv:
 old=Image.open('public/map/islington-overview.png').convert('RGB');mask=Image.new('1',im.size);brush=ImageDraw.Draw(mask)
 for c in cells:
  for f in c['buildings']:
   if f['id'] in pilot_ids:brush.polygon(pts(f['points']),fill=1)
 old.paste(im,mask=mask);im=old
im.save('public/map/islington-overview.png',optimize=True)
print(W,H,Path('public/map/islington-overview.png').stat().st_size)
# Keep the PNG for local patches and serve the same pixels in a smaller file.
im.save('public/map/islington-overview.webp',lossless=True,quality=100,method=6)
print(W,H,Path('public/map/islington-overview.webp').stat().st_size)
# Phones get a quarter of the pixels: less to download, a quarter of the GPU memory.
phone=im.resize((PHONE_WIDTH,round(PHONE_WIDTH*H/W)),Image.LANCZOS);phone.save('public/map/islington-overview-phone.webp',quality=82,method=6)
print(phone.size,Path('public/map/islington-overview-phone.webp').stat().st_size)
