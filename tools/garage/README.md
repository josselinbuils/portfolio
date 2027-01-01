# The files of the Garage app

Two scripts make everything that is in `src/apps/Garage/assets`, from the projects of the CAD app:

- `saveVehicle.ts` makes the light 3D models of a vehicle, and the light that it leaves on the floor.
- `savePictures.ts` takes the pictures of the garage, and of the light around the vehicles.

They run in Chrome, from the console of the development server (`pnpm dev`), and download their files. The first time,
Vite may reload the page to prepare the libraries: type the same lines again. Chrome may also ask to allow several
downloads.

## The vehicles

Open the project of the vehicle in the CAD app, with all its bodies visible, then type in the console:

```js
const { saveVehicle } = await import('/tools/garage/saveVehicle.ts');
await saveVehicle('honda');
```

The page does not answer meanwhile, for one to three minutes. It gives:

- `honda.glb`, for the app: the bodies are simplified, merged by material, and know how much light gets to them.
- `honda-race.glb`, for the race: lighter, without what cannot be seen from outside, with the wheels apart, and with a
  rider when it is a motorbike.
- `honda-cabin.glb`, for a car with a `cabin` in `vehicles.ts`: only what its driver sees, from the `eye` that is given
  there, with the steering wheel, the needles, the mirrors and the screen of the speed apart.
- `honda-shade.webp`, the floor below the vehicle, seen from above.

The color of a body tells its material, as listed in `helpers/materials.ts`. The nose of the vehicle has to look at the
front of the CAD app, with the wheels on the ground. The race needs a few names: `Tyre front left` or `Front tyre` for
the tyres, and `rim`, `spoke`, `disc`, `hub`… for what turns with them.

The riders are in `helpers/rider`. They are not in CAD: their clothes are made of shapes that melt into each other, in
`createJacket.ts` and the like. `riders.ts` tells who rides what, with which colors, and where the grips, the pegs and the
seat of the motorbike are.

## The pictures

From any page of the development server:

```js
const { savePictures } = await import('/tools/garage/savePictures.ts');
await savePictures();
```

It gives `garage.webp` with all the vehicles, `board.webp` with the blackboard behind a single one, `wall.webp` which is
the same without the blackboard, `inside.webp`, all around the driver of a car, with the track of the race behind the
door, and `light.webp`, what a vehicle reflects. They take about three minutes, in a tab that
has to stay visible. `savePictures({ isDraft: true })` takes small ones in a few seconds.

The garage is in `helpers/scene`. The cameras are at the top of `savePictures.ts`: the one of the vehicles has to stay the
same as in `VehicleScene.ts`, which draws the vehicle over the picture.

## Adding a vehicle

1. Save its project in the CAD app, online, with `Use as a sample` on: visitors can then open it from the garage.
2. Add its colors to `helpers/materials.ts`, run `saveVehicle`, and put the files in `src/apps/Garage/assets`, the one of
   the race in `src/apps/Garage/components/Race/assets`.
3. Add it to `src/apps/Garage/vehicles.ts`, with its characteristics, the id of its project as `sampleId`, and the stand
   of a car or of a motorbike. A car also needs the `cabin` with its `eye`, before `saveVehicle`. Then add it to
   `src/apps/Garage/components/Race/racers.ts`, with what it does on the road.
4. Give it a place on the floor in `helpers/loadVehicles.ts`, and move the others to make some room.
5. Take the pictures again, first as a draft, and replace the five files of `src/apps/Garage/assets`.
6. Update the `place` of each vehicle in `vehicles.ts`: where it is in the new `garage.webp`.
