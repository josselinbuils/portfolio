# The files of the Garage app

Three scripts make everything that is in `src/apps/Garage/assets`, from the projects of the CAD app:

- `saveVehicle.ts` makes the light 3D models of a vehicle, and the light that it leaves on the floor.
- `saveCabin.ts` makes what the driver of a car sees, for the garage and for the race.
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
- `honda-shade.webp`, the floor below the vehicle, seen from above.

The color of a body tells its material, as listed in `MATERIAL_COLORS` of `helpers/materials.ts`. The nose of the
vehicle has to look at the front of the CAD app, with the wheels on the ground. The race needs a few names: `Tyre front
left` or `Front tyre` for the tyres, and `rim`, `spoke`, `disc`, `hub`… for what turns with them.

The riders are in `helpers/rider`. They are not in CAD: their clothes are made of shapes that melt into each other, in
`createJacket.ts` and the like. `riders.ts` tells who rides what, with which colors, and where the grips, the pegs and the
seat of the motorbike are.

## The cabins

For a car with a `cabin` in `vehicles.ts`, everything is seen from the `eye` that is given there. With its project open in
the CAD app, in a tab that has to stay visible:

```js
const { saveCabin } = await import('/tools/garage/saveCabin.ts');
await saveCabin('honda');
```

It takes about ten minutes, less than one with `{ isDraft: true }`, and only makes some of the files with
`{ names: ['inside', 'light'] }`:

- `honda-inside.webp`, all around the driver in the garage, and `honda-inside-front.webp`, which is as sharp as a screen
  where one looks most. The garage shows nothing else.
- `honda-cabin.glb`, for the race: only what can be seen from the seat, with what moves apart (the steering wheel, the
  needles, the mirrors, and the screens that the race draws by itself).
- `honda-light.webp`, the light that each surface of this model gets from the sky, as seen from the seat, and
  `honda-light-wheel.webp`, the same with the steering wheel in front. They go with the model: make the three together.

The name of a body tells its material here, in `CABIN_MATERIALS` of `helpers/materials.ts`: the first line that matches.
The grain of the leathers, the plastics and the fabrics is drawn by `grains.ts` of the race, in real millimetres, both in
the race and in the pictures. `surroundings.ts` tells what the pictures show of everything around.

What the project of a car does not have is made by code, in a folder of `helpers/cabin` with its name. In `honda.ts`,
`replaced` takes bodies of the project away by their names, `prepare` cuts, moves or colors some others, and `createNodes`
gives the new shapes, with their materials and pictures. They are in millimetres, `[left, up, nose]`, and made with
`shapes.ts`. `bodies.ts` finds the surfaces of the project to lay them on, `pictures.ts` puts the screens, and
`LabelSheet.ts` gathers what is printed on the keys in one picture. The project itself is never changed.

## The pictures

From any page of the development server:

```js
const { savePictures } = await import('/tools/garage/savePictures.ts');
await savePictures();
```

It gives `garage.webp` with all the vehicles, `board.webp` with the blackboard behind a single one, `wall.webp` which is
the same without the blackboard, and `light.webp`, what a vehicle reflects. They take about three minutes, in a tab that
has to stay visible. `savePictures({ isDraft: true })` takes small ones in a few seconds.

The garage is in `helpers/scene`. The cameras are at the top of `savePictures.ts`: the one of the vehicles has to stay the
same as in `VehicleScene.ts`, which draws the vehicle over the picture.

## Adding a vehicle

1. Save its project in the CAD app, online, with `Use as a sample` on: visitors can then open it from the garage.
2. Add its colors to `helpers/materials.ts`, run `saveVehicle`, and put the files in `src/apps/Garage/assets`, the one of
   the race in `src/apps/Garage/components/Race/assets`.
3. Add it to `src/apps/Garage/vehicles.ts`, with its characteristics, the id of its project as `sampleId`, and the stand
   of a car or of a motorbike. Then add it to `src/apps/Garage/components/Race/racers.ts`, with what it does on the road.
   A car also needs the `cabin` with its `eye`, the materials of its bodies in `CABIN_MATERIALS`, its shapes in `CABINS`
   of `helpers/createCabinNodes.ts`, and the files of `saveCabin`.
4. Give it a place on the floor in `helpers/loadVehicles.ts`, and move the others to make some room.
5. Take the pictures again, first as a draft, and replace the four files of `src/apps/Garage/assets`.
6. Update the `place` of each vehicle in `vehicles.ts`: where it is in the new `garage.webp`.
