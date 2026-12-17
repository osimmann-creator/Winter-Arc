#!/bin/bash
# Renders every video and still the app uses and drops them into ../app/assets.
# Videos are 1080x2348 (the iPhone 18 Pro's shape) so they fill the phone; the app copies are 720x1566.
#   ./scripts/build_app_assets.sh                 (everything)
#   ONLY="GunShow TheCoin" ./scripts/build_app_assets.sh   (just those compositions)
#   ONLY="Intro" / ONLY="Stills"
set -e
cd "$(dirname "$0")/.."
# the app's assets folder: ../app/assets in the working copy, ../assets in the GitHub repo (this folder is animations/)
if [ -d ../app/assets ]; then APP=../app/assets; else APP=../assets; fi
CHROME=${CHROME:-/usr/bin/google-chrome}
# CONCURRENCY=2 ./scripts/build_app_assets.sh  renders more frames in parallel
CONC="${CONCURRENCY:+--concurrency=$CONCURRENCY} --timeout=${TIMEOUT:-240000}"
R="npx remotion"
mkdir -p out/videos out/frames "$APP/celebrations" "$APP/intro" "$APP/mascot" "$APP/icons" "$APP/demo"

# composition : app video id : poster time (s) : sample-feed photo? (1 = yes)
# (Scared3D ... Groundhog3D are the inside jokes in 3D with the Blender Flexander: src/three/Jokes3D.tsx;
#  SpeedDemon3D and on are the activity clips in 3D with him: src/three/Activity3D.tsx)
MAP="
Gym:gym-1:3.8:1
Gym3D:gym-1-3d:3.8:0
GunShow3D:gym-2-3d:3.9:0
LegDay3D:gym-3-3d:3.9:0
AtlasMode3D:gym-4-3d:3.9:0
MirrorCheck3D:gym-5-3d:4.0:0
RaiseTheBar3D:gym-6-3d:3.9:0
BoxJump3D:gym-7-3d:3.9:0
RopeStorm3D:gym-8-3d:3.9:0
GainsShake3D:gym-9-3d:3.9:0
HammerTime3D:gym-10-3d:3.9:0
ZeusMode3D:gym-11-3d:3.9:0
RaiseTheBarBlender3D:gym-6-3d-blender:3.9:0
HammerTimeBlender3D:gym-10-3d-blender:3.9:0
BeastModeBlender3D:gym-1-3d-blender:3.8:0
AtlasModeBlender3D:gym-4-3d-blender:3.9:0
LegDayBlender3D:gym-3-3d-blender:3.9:0
RopeStormBlender3D:gym-8-3d-blender:3.9:0
BoxJumpBlender3D:gym-7-3d-blender:3.9:0
GainsShakeBlender3D:gym-9-3d-blender:3.9:0
MirrorCheckBlender3D:gym-5-3d-blender:4.0:0
GunShowBlender3D:gym-2-3d-blender:3.9:0
Scared3D:joke-scared-3d:1.7:0
GrandTheft3D:joke-grandtheft-3d:1.4:0
Wanted3D:joke-wanted-3d:2.2:0
Busted3D:joke-busted-3d:1.95:0
Wasted3D:joke-wasted-3d:2.6:0
Parole3D:joke-parole-3d:2.1:0
Partners3D:joke-partners-3d:2.7:0
WarHero3D:joke-warhero-3d:3.0:0
Thanksgiving3D:joke-thanksgiving-3d:3.0:0
Xmas3D:joke-xmas-3d:3.3:0
Nye3D:joke-nye-3d:3.0:0
Groundhog3D:joke-groundhog-3d:3.0:0
Crossing3D:joke-crossing-3d:3.2:0
FinalCall3D:joke-finalcall-3d:2.9:0
Worthit3D:joke-worthit-3d:2.4:0
MyCar3D:joke-mycar-3d:2.6:0
NoMap3D:joke-nomap-3d:3.3:0
Basement3D:joke-basement-3d:2.3:0
Coin3D:joke-coin-3d:3.3:0
BlueHair3D:joke-bluehair-3d:3.0:0
Iron3D:joke-iron-3d:3.0:0
Bag3D:joke-bag-3d:3.3:0
CrashOut3D:joke-crashout-3d:2.8:0
Fight3D:joke-fight-3d:3.6:0
Puke3D:joke-puke-3d:3.0:0
MMA3D:joke-mma-3d:3.4:0
Radiator3D:joke-radiator-3d:3.4:0
Mom3D:joke-mom-3d:3.6:0
Nets3D:joke-nets-3d:3.6:0
Liquor3D:joke-liquor-3d:3.6:0
Satellite3D:joke-satellite-3d:3.5:0
Phil3D:joke-phil-3d:3.1:0
Timesheet3D:joke-timesheet-3d:3.5:0
Valentine3D:joke-valentine-3d:1.7:0
Besties3D:joke-besties-3d:3.0:0
BestOf403D:joke-bestof40-3d:3.0:0
Cleared3D:joke-cleared-3d:3.0:0
Diet3D:joke-diet-3d:3.0:0
Fridge3D:joke-fridge-3d:3.0:0
Jailbreak3D:joke-jailbreak-3d:3.0:0
LockedOut3D:joke-lockedout-3d:3.0:0
PullOut3D:joke-pullout-3d:3.0:0
Retire3D:joke-retire-3d:3.0:0
Signal3D:joke-signal-3d:3.0:0
Spring3D:joke-spring-3d:3.0:0
Volcano3D:joke-volcano-3d:3.0:0
Mayo3D:joke-mayo-3d:2.8:0
KickedOut3D:joke-kickedout-3d:2.0:0
KickedOut23D:joke-kickedout2-3d:2.3:0
SpeedDemon3D:run-1-3d:2.2:0
FrostMiles3D:run-2-3d:1.6:0
Torch3D:run-3-3d:3.4:0
NightOwl3D:run-4-3d:1.4:0
GooseChase3D:run-5-3d:1.5:0
RushHour3D:run-6-3d:1.5:0
GreenLight3D:run-7-3d:1.4:0
PigeonPanic3D:run-8-3d:2.0:0
BridgeRun3D:run-9-3d:2.9:0
CoffeeRun3D:run-10-3d:1.7:0
BikeKOM3D:bike-1-3d:2.1:0
BikeSendIt3D:bike-2-3d:1.6:0
BikeSprint3D:bike-3-3d:1.75:0
MMAKnockout3D:mma-1-3d:2.2:0
MMAMainEvent3D:mma-2-3d:2.75:0
MMAFlyingKnee3D:mma-3-3d:2.4:0
MMAChamp3D:mma-4-3d:2.7:0
JickleKing3D:jickle-1-3d:2.2:0
JickleChef3D:jickle-2-3d:3.2:0
JickleErne3D:jickle-3-3d:1.17:0
JickleJickled3D:jickle-4-3d:2.15:0
JickleQuick3D:jickle-5-3d:1.55:0
VoloSkySpike3D:volo-1-3d:2.4:0
SoccerGolazo3D:soccer-1-3d:2.2:0
DateNight3D:date-1-3d:2.6:0
CheersFellas3D:beers-1-3d:2.2:0
BigBrain3D:reading-1-3d:2.2:0
GunShow:gym-2:2.3:0
LegDay:gym-3:2.55:0
Atlas:gym-4:2.4:0
Mirror:gym-5:4.2:0
Run:run-1:2.2:1
FrostMiles:run-2:1.6:0
Torch:run-3:3.4:0
NightOwl:run-4:1.4:0
GooseChase:run-5:1.5:0
Jickle:jickle-1:2.2:1
Volo:volo-1:2.2:1
Soccer:soccer-1:2.2:1
Date:date-1:2.2:1
Beers:beers-1:2.2:1
Reading:reading-1:2.2:1
TheCoin:joke-coin:2.8:0
BlueHair:joke-bluehair:2.6:0
TheIron:joke-iron:1.0:0
MMA:mma-1:1.8:1
CrashOut:joke-crashout:2.0:0
SatelliteHouse:joke-satellite:3.6:0
TheBag:joke-bag:2.9:0
DylanFights:joke-fight:2.4:0
PukedOn:joke-puke:1.6:0
MMAGuy:joke-mma:1.4:0
TheRadiator:joke-radiator:2.3:0
JakesMom:joke-mom:1.3:0
NetsGame:joke-nets:2.3:0
LiquorRun:joke-liquor:3.4:0
PunxsutawneyPhil:joke-phil:2.0:0
ScaredOfGirls:joke-scared:1.2:0
TimeSheet:joke-timesheet:2.6:0
PullUp:gym-6:2.75:0
BoxJump:gym-7:2.8:0
RopeStorm:gym-8:1.9:0
GainsShake:gym-9:2.9:0
HammerTime:gym-10:2.45:0
RushHour:run-6:1.5:0
GreenLight:run-7:1.4:0
PigeonPanic:run-8:2.0:0
BridgeRun:run-9:2.9:0
CoffeeRun:run-10:1.7:0
MMAMainEvent:mma-2:2.75:0
MMAFlyingKnee:mma-3:1.75:0
MMAChamp:mma-4:2.4:0
JickleChef:jickle-2:3.2:0
JickleErne:jickle-3:1.17:0
JickleJickled:jickle-4:2.15:0
JickleQuick:jickle-5:1.55:0
BikeKOM:bike-1:2.1:0
BikeSendIt:bike-2:1.6:0
BikeSprint:bike-3:1.75:0
"
want() { [ -z "$ONLY" ] && return 0; for w in $ONLY; do [ "$w" = "$1" ] && return 0; done; return 1; }

for row in $MAP; do
  IFS=: read comp id poster photo <<< "$row"
  want "$comp" || continue
  master=(--crf=20 --x264-preset=veryfast)
  mobile=(-crf 26 -preset veryfast)
  downscale=scale=720:1566
  poster_quality=80
  extra=()
  case "$comp" in
    Gym|Atlas|Mirror|*3D)
      master=(--crf=17 --x264-preset=medium --image-format=png)
      mobile=(-crf 20 -preset slow)
      downscale=scale=720:1566:flags=lanczos,setsar=1
      poster_quality=90
      ;;
  esac
  # the Three.js clips (*3D) need WebGL in headless Chrome (GL=angle on a machine with a GPU)
  [[ "$comp" == *3D ]] && extra=(--gl="${GL:-swangle}")
  $R render "$comp" "out/videos/$id.mp4" --codec=h264 "${master[@]}" "${extra[@]}" --browser-executable="$CHROME" --log=error $CONC
  ffmpeg -y -loglevel error -i "out/videos/$id.mp4" -vf "$downscale" -c:v libx264 "${mobile[@]}" \
    -pix_fmt yuv420p -movflags +faststart -an "$APP/celebrations/$id.mp4"
  python3 scripts/sound.py mix "$id"   # soundtrack from sound/cues.py (Earshot + Openverse)
  ffmpeg -y -loglevel error -ss "$poster" -i "out/videos/$id.mp4" -frames:v 1 -vf scale=360:782 -c:v libwebp -quality "$poster_quality" "$APP/celebrations/$id.webp"
  if [ "$photo" = "1" ]; then
    # square "proof photo" for the sample feed (the 1080x1920 design frame starts 214px down)
    cat=${id%-1}
    ffmpeg -y -loglevel error -ss 2.0 -i "out/videos/$id.mp4" -frames:v 1 -vf "crop=1080:1080:0:774,scale=720:720" -c:v libwebp -quality 78 "$APP/demo/$cat.webp"
  fi
  echo "done $id"
done
if [ -z "$ONLY" ] || want Intro; then
  $R render Intro out/videos/intro.mp4 --codec=h264 --crf=20 --x264-preset=veryfast --browser-executable="$CHROME" --log=error $CONC
  ffmpeg -y -loglevel error -i out/videos/intro.mp4 -vf scale=720:1566 -c:v libx264 -crf 27 -preset veryfast -pix_fmt yuv420p -movflags +faststart -an "$APP/intro/intro.mp4"
  python3 scripts/sound.py mix intro
  ffmpeg -y -loglevel error -i out/videos/intro.mp4 -frames:v 1 -vf scale=720:1566 -c:v libwebp -quality 80 "$APP/intro/intro-first.webp"
  ffmpeg -y -loglevel error -sseof -0.05 -i out/videos/intro.mp4 -frames:v 1 -vf scale=720:1566 -c:v libwebp -quality 82 "$APP/intro/intro-last.webp"
  echo "done intro"
fi
if [ -z "$ONLY" ] || want Stills; then
  for pose in wave flex thumbs cheer shrug point head; do
    $R still Mascot "out/frames/mascot-$pose.png" --props="{\"pose\":\"$pose\"}" --browser-executable="$CHROME" --log=error
  done
  $R still AppIcon out/frames/app-icon.png --browser-executable="$CHROME" --log=error
  $R still AppIconMaskable out/frames/app-icon-maskable.png --browser-executable="$CHROME" --log=error
  python3 scripts/pack_stills.py "$APP"
  echo "done stills"
fi
