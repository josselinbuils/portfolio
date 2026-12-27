# From Fusion 360 to the CAD app

Turns the history of a Fusion design into a CAD document with the same steps: its sketches with their constraints
and sizes, then the features made from them. The volume of each body is compared with the one of Fusion.

## 1. Export from Fusion

1. In Fusion, open `Utilities > Add-Ins > Scripts and Add-Ins`, add a script from this device and pick the
   `ExportTimeline` folder.
2. Open a design that keeps its history, run `ExportTimeline` and choose where to save the JSON file. The script also
   offers to save the final shape next to it, as a STEP file.

The script goes through the timeline step by step, then puts it back where it was. The JSON file has the names of the
Fusion API, in centimetres and radians.

## 2. Convert

From the root of the repository:

```sh
pnpm exec tsx tools/fusion/convertTimeline.ts <timeline.json> <part.cad>
```

`-v` also prints each step, with the number of features it gives and the volume of the bodies it changes: the first gap
tells which step to look at. Then open the `.cad` file in the CAD app.

What cannot be converted is left out and listed at the end with the reason, and the next steps still run.

## What is not converted

- Threads, even the modelled ones, which change the volume.
- Bodies that come from a mesh, and the steps made on them: the export does not have the triangles. Pictures and
  construction planes are left out too, but what is placed on a plane is at the right position.
- Extrusions whose profile Fusion has lost, except a cut through all of a single body: its profile is drawn again from the
  edges that it left, if that removes as much as in Fusion.
- Tapered and thin extrusions, fillets with a variable radius and chamfers with two sizes.
- Sweeps, lofts, shells, patterns, and any other feature that is not listed in `helpers/convertStep.ts`.
- Constraints that the CAD app does not have, like the symmetry, and texts in sketches.
- Colors of single faces.

Some features are made of several ones: a hole is a cut, and an extrusion that makes several bodies becomes an extrusion
for each of them.
