"""Rebuild with python3 tools/icons.py /path/to/@phosphor-icons/core (2.1.1)."""
from pathlib import Path
import re,json,sys,xml.etree.ElementTree as ET
base=Path(sys.argv[1])
assert json.loads((base/'package.json').read_text())['version']=='2.1.1'
root=Path(__file__).resolve().parent.parent/'assets'
groups={
  "Essentials": "sparkle heart sun star flower globe-hemisphere-east hand-peace smiley lightning infinity shooting-star crown diamond seal seal-check medal trophy flag-pennant key magic-wand thumbs-up hands-clapping gift confetti peace eyes yin-yang clover fire",
  "Nature": "leaf plant flower-lotus flower-tulip tree-palm mountains cactus butterfly moon-stars planet rainbow cloud-sun cloud-moon snowflake wave-sine waves drop wind cloud-rain bird cat dog fish paw-print spiral sun-horizon tree feather orange-slice",
  "Food": "coffee coffee-bean bowl-food fork-knife wine martini cheers beer-stein cake cookie bread ice-cream pizza hamburger popcorn carrot pepper egg-crack shrimp cooking-pot bowl-steam avocado champagne tea-bag chef-hat pint-glass",
  "Design": "pencil-simple paint-brush palette pencil-ruler pen-nib pen-nib-straight eraser shapes cube stamp scissors paint-roller bezier-curve circles-four swatches stack squares-four circle-half-tilt circle-dashed triangle hexagon polygon rectangle pentagon star-four star-half intersect three-d",
  "Travel": "airplane-tilt map-trifold map-pin compass compass-rose suitcase bicycle car taxi van boat sailboat train bus globe navigation-arrow camera lighthouse buildings house-line tent suitcase-rolling anchor path park couch",
  "Media": "music-notes music-note-simple guitar microphone headphones vinyl-record film-strip video-camera image images-square play-circle speaker-high broadcast radio television-simple game-controller book-open newspaper article text-aa text-t telegram-logo paper-plane-tilt chat-centered-text chats megaphone-simple",
  "Business": "shopping-bag shopping-cart storefront handbag tag ticket barcode qr-code package currency-dollar wallet credit-card trend-up chart-bar chart-pie briefcase building-office presentation-chart truck rocket-launch receipt calendar-blank calendar-check timer clock alarm bell users user-circle handshake",
  "Interface": "arrow-up-right arrow-down-right arrow-right arrow-left arrow-up arrow-down arrow-bend-down-right arrows-out arrows-clockwise link-simple paperclip download-simple upload-simple envelope-simple phone device-mobile laptop desktop mouse cursor-click gear-six sliders-horizontal check-circle check-square plus-circle x-circle trash lock-open bookmark-simple eye magnifying-glass"
}
atlas={}; first={}
for group,names in groups.items():
 for name in names.split():
    variants={}
    for style in ('regular','fill','duotone'):
        f=base/'assets'/style/(name+('' if style=='regular' else '-'+style)+'.svg')
        if not f.exists():break
        svg=ET.parse(f).getroot()
        assert svg.get('viewBox')=='0 0 256 256'
        paths=[]
        for el in svg:
            assert el.tag.endswith('}path') and not set(el.attrib)-{'d','opacity','fill-rule','clip-rule','fill'},(name,el.attrib.keys())
            d=el.get('d')
            assert re.fullmatch('[AaCcHhLlMmQqSsTtVvZzEe0-9., +\\-]+',d)
            op=el.get('opacity','1')
            assert 0<=float(op)<=1
            rule=' fill-rule="evenodd"' if el.get('fill-rule')=='evenodd' else ''
            paths.append(f'<path opacity="{op}"{rule} d="{d}"/>')
        assert paths
        variants[name+'-'+style]='<g fill="currentColor">'+''.join(paths)+'</g>'
    if len(variants)==3:
        atlas.update(variants)
        first[name]=group
    else:print('not included:',name)
assert len(first)==225 and len(atlas)==675
(root/'icons.json').write_text(json.dumps(atlas,separators=(',',':')))
(root/'icon-names.json').write_text(json.dumps(first,indent=1))
(root/'Phosphor-LICENSE.txt').write_text((base/'LICENSE').read_text())
print(len(first),'symbols',len(atlas),'variants')
