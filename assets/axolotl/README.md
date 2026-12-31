# Axolotl animation work

Working assets, December 31, 2026.

## Deliverables

- axolotl-animated.blend — editable Blender 5.1 project. Includes the skinned body, a separate skinned gill-filament mesh, packed textures, preview lighting/camera and two actions (Idle active at frame 0, Swim available in the Action Editor).
- axolotl-animated.glb — self-contained glTF 2.0 asset, approximately 1.95 MB, with rig, two mesh primitives, embedded textures and both animation clips. This is the file to load with a future Three.js GLTFLoader.
- axolotl-animation-preview.mp4 — 8-second video rendered from the reimported GLB. First four seconds show Idle, followed by two cycles of Swim.
- glb-verification.json and deformation.json — export and inspection evidence.

To inspect the rig in Blender, open the new project, enable viewport overlays and select the armature. Enter Pose Mode or use the Action Editor to choose either animation. The timeline defaults to the 96-frame Idle clip at 24 fps. Swim covers frames 0–48; set the playback range to this interval to inspect it in isolation. Both actions loop in place. The preview lighting and camera are excluded from the GLB.

## Source and repair

Source files (left intact):

- Original rig folder: axolotl_with_bones_parentedtomesh.blend
- Original model folder: Axolotl_A_pose.obj
- Original texture folder: textures_axolotl

The old rigged body contained 4,175 vertices and 4,274 faces. Inspection found 1,536 duplicate vertex positions and 1,378 spatially duplicate face sets, causing visible overlapping-surface artifacts. The purchased A-pose model contained 2,129 vertices and 2,137 faces, with no spatially duplicate face sets. All its vertices matched the old rig within 0.00034 Blender units, allowing transfer of the existing weights.

The repaired body uses the original, clean mesh, weight transfer averaged across coincident source positions, normalization and a maximum of four weights per vertex. The original rig had asymmetric IK/rotation constraints; the repaired copy uses forward kinematics with the 125-bone skeleton and symmetric animation. The original controller setup remains in the original local Blender project. The glTF uses simple skinned animation with no external dependencies. The texture material uses the original diffuse and normal maps downscaled to 1024 pixels and embedded. Newly generated gill filaments follow the existing six gill chains as a separate mesh.

## Verified

- Reimported the exported GLB into Blender 5.1 successfully.
- 125 skin joints, two mesh primitives, 31,557 triangles and two embedded images.
- Idle action is 4 seconds. Swim action is 2 seconds. Both return exactly to the initial body positions in the Blender sampled deformation check.
- No unweighted vertices in either exported skinned mesh; maximum four weights for the body and two for the gill filaments.
- Sampled 33 Idle and 17 Swim poses; the maximum 99th-percentile body edge length increase across all sampled poses was approximately 2.0% and 6.7% respectively. Very short edges (under 0.004 Blender units) were excluded from this metric. This is a deformation check, not a collision simulation.
- Reimported Swim action moved the tail tip approximately 1.55 Blender units side to side on a body approximately 4.61 units long. The preview video was rendered from the imported asset.

## Remaining art and publication work

The asset is an animation-ready prototype using the purchased Lucy texture. The render has a simplified low-poly body, and the original hind feet/rig appear to have four digits per side instead of the typical five. [Axolotl limb anatomy research](https://onlinelibrary.wiley.com/doi/full/10.1002/reg2.17) confirms the usual four forelimb and five hind-limb digits. Verify and correct the mesh anatomy before using it as a scientific illustration. Eye pigment is currently baked into the diffuse texture. The genetics visualizer still needs separate eye and chromatophore material masks, mapped regional skin pigmentation, and species/age-specific reference calibration.

The original download folder did not include identifiable license terms. Confirm that public interactive redistribution of the modified model is permitted under the purchase terms before serving the GLB on the public website. The asset is stored outside the served static directory pending website integration.
