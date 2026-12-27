"""Exports the timeline of the active design as JSON, and its bodies as STEP.

The JSON keeps the names of the Fusion API and its units: centimetres and
radians. Each step is read with the timeline just before it, as what a feature
was made from may no longer exist after it.
"""

import json
import os
import re
import traceback

import adsk
import adsk.core
import adsk.fusion

FORMAT = 'fusion-timeline'
VERSION = 1

DECIMALS = 9
MAX_DEPTH = 4
# Reading the look of each face of a converted mesh would freeze Fusion
MAX_LOOK_FACES = 1000

# Only these objects are read in full: from the others, everything is within
# reach, up to the account of the user.
NESTED_TYPES = re.compile(
    r'(Definition|EdgeSet|FaceSet|Geometry|Info|Motion|Path|PathEntity'
    r'|LoftCenterLineOrRail|LoftSection|Settings)$'
)

# What a feature gives rather than what it is made from, or what is written
# elsewhere.
SKIPPED_PROPERTIES = {
    'asNurbsCurve',
    'assemblyContext',
    'attributes',
    'baseFeature',
    'bodies',
    'boundingBox',
    'curveType',
    'endFace',
    'endFaces',
    'entityToken',
    'errorOrWarningMessage',
    'evaluator',
    'faces',
    'healthState',
    'isParametric',
    'isSuppressed',
    'isValid',
    'linkedFeatures',
    'name',
    'nativeObject',
    'objectType',
    'parentComponent',
    'parentFeature',
    'parentPath',
    'parentSketch',
    'patternElements',
    'resultFeatures',
    'sideFaces',
    'startFace',
    'startFaces',
    'surfaceType',
    'thisown',
    'timelineObject',
}

SKIPPED_SKETCH_PROPERTIES = SKIPPED_PROPERTIES | {
    'connectedEntities',
    'geometricConstraints',
    'isDeletable',
    'isSelectable',
    'isVisible',
    'sketchDimensions',
    'worldGeometry',
}


class ExportError(Exception):
    """Explained to the user as it is."""


def run(_context):
    app = adsk.core.Application.get()
    ui = app.userInterface

    try:
        design = get_design(app)
        path = ask_path(ui, app.activeDocument.name)

        if path is None:
            return
        document = export_design(app, design)

        if document is None:
            return
        content = json.dumps(document, ensure_ascii=False, indent=1)

        with open(path, 'w', encoding='utf-8') as file:
            file.write(content)

        step_path = export_bodies(ui, design, path)
        ui.messageBox(get_summary(document, path, step_path))
    except ExportError as error:
        ui.messageBox(str(error))
    except Exception:  # Fusion would hide it
        ui.messageBox(f'The export failed:\n{traceback.format_exc()}')


def get_design(app):
    document = app.activeDocument
    product = document and document.products.itemByProductType(
        'DesignProductType'
    )
    design = adsk.fusion.Design.cast(product)

    if not design:
        raise ExportError('Open a design first.')
    if design.designType != adsk.fusion.DesignTypes.ParametricDesignType:
        raise ExportError('This design does not have any timeline.')
    if not adsk.fusion.Component.cast(design.activeEditObject):
        raise ExportError('Finish the sketch or the form being edited first.')
    return design


def ask_path(ui, name):
    dialog = ui.createFileDialog()
    dialog.title = 'Export the timeline'
    dialog.filter = 'JSON (*.json)'
    dialog.initialFilename = re.sub(r'[<>:"/\\|?*]', '-', name) + '.json'

    if dialog.showSave() != adsk.core.DialogResults.DialogOK:
        return None
    return dialog.filename


def export_bodies(ui, design, path):
    """Returns the path of the STEP file, None if it was not written."""
    step_path = os.path.splitext(path)[0] + '.step'
    manager = design.exportManager

    # The dialog of the JSON only asked for this one
    if os.path.exists(step_path) and ui.messageBox(
        f'Replace {step_path}?',
        'Export the timeline',
        adsk.core.MessageBoxButtonTypes.YesNoButtonType,
    ) != adsk.core.DialogResults.DialogYes:
        return None

    try:
        options = manager.createSTEPExportOptions(
            step_path, design.rootComponent
        )
        return step_path if manager.execute(options) else None
    except RuntimeError:
        return None


def get_summary(document, path, step_path):
    steps = document['timeline']
    components = document['components']
    lines = [
        f'{len(steps)} steps exported to {path}',
        f'Bodies exported to {step_path}'
        if step_path
        else 'The bodies were not exported: use File > Export for the STEP.',
    ]
    # What is worth fixing in Fusion before exporting again
    warnings = {
        'Steps with a problem in Fusion': [
            step['name'] for step in steps if step.get('healthState')
        ],
        'Hidden bodies, which the STEP may not have': [
            body['name']
            for component in components
            for body in component['bodies']
            if body['isVisible'] is False
        ],
        'Meshes, which are not exported (keep their files)': [
            body['name']
            for component in components
            for body in component['meshBodies']
        ],
    }

    if document['rolledBackSteps']:
        lines.append(
            f'{document["rolledBackSteps"]} steps are after the marker of the'
            ' timeline and were not exported.'
        )
    lines.extend(
        f'{title}: {get_list(names)}'
        for title, names in warnings.items()
        if names
    )
    return '\n\n'.join(lines)


def get_list(names, limit=10):
    others = len(names) - limit
    return ', '.join(names[:limit]) + (
        f' and {others} more' if others > 0 else ''
    )


def export_design(app, design):
    """Returns None when the user cancels. The timeline is always put back."""
    timeline = design.timeline
    collapsed_groups = expand_groups(timeline)
    count = timeline.count
    # Read once the groups are expanded, as they count as one step otherwise
    position = timeline.markerPosition
    dialog = app.userInterface.createProgressDialog()
    dialog.isCancelButtonShown = True

    try:
        dialog.show('Export the timeline', 'Step %v of %m', 0, position)
        steps = []

        for index in range(position):
            if dialog.wasCancelled:
                return None
            steps.append(export_step(timeline, index))
            dialog.progressValue = index + 1
            adsk.doEvents()

        move_marker(timeline, position)
        looks = Looks()

        return {
            'format': FORMAT,
            'version': VERSION,
            'fusionVersion': app.version,
            'name': app.activeDocument.name,
            'units': {'angle': 'rad', 'length': 'cm'},
            'defaultLengthUnits': design.unitsManager.defaultLengthUnits,
            'rolledBackSteps': count - position,
            'userParameters': [
                describe_parameter(parameter)
                for parameter in design.userParameters
            ],
            'components': [
                describe_component(component, looks)
                for component in design.allComponents
            ],
            # Once the components are read
            'appearances': list(looks.appearances.values()),
            'materials': list(looks.materials.values()),
            'timeline': steps,
        }
    finally:
        dialog.hide()
        move_marker(timeline, position)

        for group in collapsed_groups:
            group.isCollapsed = True


def expand_groups(timeline):
    """Returns the ones to collapse again."""
    groups = [group for group in timeline.timelineGroups if group.isCollapsed]

    for group in groups:
        group.isCollapsed = False
    return groups


def move_marker(timeline, position):
    if timeline.markerPosition != position:
        timeline.markerPosition = position


def export_step(timeline, index):
    item = timeline.item(index)
    entity = read(item, 'entity')
    step = {
        'index': index,
        'name': item.name,
        'type': get_type(entity),
    }
    component = read(entity, 'parentComponent') or read(entity, 'component')
    group = item.parentGroup

    if component:
        step['component'] = component.name
    if group:
        step['group'] = group.name

    if adsk.fusion.Sketch.cast(entity):
        move_marker(timeline, index + 1)
        step['sketch'], errors = describe_sketch(entity)
    elif adsk.fusion.Occurrence.cast(entity):
        move_marker(timeline, index + 1)
        step['occurrence'], errors = describe_occurrence(entity), {}
    else:
        move_marker(timeline, index)
        inputs, errors = describe(entity)
        move_marker(timeline, index + 1)
        complete(inputs, errors, *describe(entity))
        step['inputs'] = inputs

    # What is after the marker is neither healthy nor computed
    health_states = adsk.fusion.FeatureHealthStates
    health_state = read(item, 'healthState')

    if health_state != health_states.HealthyFeatureHealthState:
        step['healthState'] = get_enum_name(health_states, health_state)
        step['message'] = read(item, 'errorOrWarningMessage')

    bodies = read(entity, 'bodies')

    if bodies:
        step['bodies'] = [describe_body(body) for body in bodies]
    if item.isSuppressed:
        step['isSuppressed'] = True
    elif errors:
        step['errors'] = errors
    return step


def complete(inputs, errors, later_inputs, later_errors):
    """Some properties can only be read once their feature is computed."""
    for name, value in later_inputs.items():
        if inputs.get(name) is None and value is not None:
            inputs[name] = value
            errors.pop(name, None)

    for name, message in later_errors.items():
        if name not in inputs:
            errors.setdefault(name, message)


# Sketches


def describe_sketch(sketch):
    ids = SketchIds(sketch)
    errors = {}
    description = {
        'isFullyConstrained': read(sketch, 'isFullyConstrained'),
        'isVisible': read(sketch, 'isLightBulbOn'),
        'referencePlane': to_json(read(sketch, 'referencePlane'), ids),
        # In the space of the component, everything else is in the one of the
        # sketch
        'origin': to_json(sketch.origin, ids),
        'xDirection': to_json(sketch.xDirection, ids),
        'yDirection': to_json(sketch.yDirection, ids),
        'originPoint': ids.get(read(sketch, 'originPoint')),
    }

    lists = {
        'points': ids.points,
        'curves': ids.curves,
        'texts': read(sketch, 'sketchTexts') or [],
        'constraints': read(sketch, 'geometricConstraints') or [],
        'dimensions': read(sketch, 'sketchDimensions') or [],
    }

    for list_name, entities in lists.items():
        description[list_name] = []

        for index, entity in enumerate(entities):
            values, entity_errors = describe(
                entity,
                ids,
                # Fusion fails on this one unless there is a reference
                SKIPPED_SKETCH_PROPERTIES | {'referencedEntity'}
                if read(entity, 'isReference') is False
                else SKIPPED_SKETCH_PROPERTIES,
            )
            entity_id = ids.get(entity)
            description[list_name].append({
                **({'id': entity_id} if entity_id else {}),
                'type': get_type(entity),
                # Most of the flags are false
                **{
                    name: value
                    for name, value in values.items()
                    if value is not None and value is not False
                },
            })
            errors.update({
                f'{list_name}[{index}].{name}': message
                for name, message in entity_errors.items()
            })

    description['profiles'] = [
        describe_profile(profile, ids)
        for profile in read(sketch, 'profiles') or []
    ]
    return description, errors


def describe_profile(profile, ids=None):
    sketch = profile.parentSketch
    ids = ids if ids and ids.sketch == sketch else SketchIds(sketch)
    properties = call(profile.areaProperties)

    return {
        'type': 'Profile',
        'sketch': describe_owner(sketch),
        'area': to_json(read(properties, 'area')),
        'centroid': to_json(read(properties, 'centroid')),
        'loops': [
            {
                'isOuter': loop.isOuter,
                # The geometry is only the part of the curve that is used
                'curves': [
                    {
                        'curve': ids.get(read(curve, 'sketchEntity')),
                        'geometry': to_json(read(curve, 'geometry')),
                    }
                    for curve in loop.profileCurves
                ],
            }
            for loop in profile.profileLoops
        ],
    }


class SketchIds:
    """Names the points and the curves of a sketch after their position."""

    def __init__(self, sketch):
        self.sketch = sketch
        self.points = list(sketch.sketchPoints)
        self.curves = list(sketch.sketchCurves)
        self._ids = {}

        for prefix, entities in (('p', self.points), ('c', self.curves)):
            for index, entity in enumerate(entities):
                self._ids.setdefault(self._get_key(entity), []).append(
                    (entity, f'{prefix}{index}')
                )

    def get(self, entity):
        if entity is None:
            return None
        # The objects of Fusion can be compared but not hashed
        return next(
            (
                entity_id
                for candidate, entity_id in self._ids.get(
                    self._get_key(entity), []
                )
                if candidate == entity
            ),
            None,
        )

    @staticmethod
    def _get_key(entity):
        if get_type(entity) == 'SketchPoint':
            return ('SketchPoint', *to_json(entity.geometry))
        return (get_type(entity), to_json(read(entity, 'length')))


# Bodies and components


def describe_component(component, looks):
    return {
        'name': component.name,
        'isRoot': component == component.parentDesign.rootComponent,
        'occurrences': [
            {
                **describe_occurrence(occurrence),
                'appearance': looks.add_appearance(
                    read(occurrence, 'appearance')
                ),
            }
            for occurrence in component.occurrences
        ],
        'bodies': [
            {**describe_body(body), **looks.describe_body(body)}
            for body in component.bRepBodies
        ],
        'meshBodies': [
            describe_owner(body) for body in read(component, 'meshBodies') or []
        ],
    }


class Looks:
    """Appearances and materials, described once and then named."""

    def __init__(self):
        self.appearances = {}
        self.materials = {}

    def describe_body(self, body):
        appearance = self.add_appearance(read(body, 'appearance'))

        return {
            'appearance': appearance,
            'material': self.add_material(read(body, 'material')),
            'opacity': to_json(read(body, 'opacity')),
            'faceAppearances': self.describe_faces(body, appearance),
        }

    def describe_faces(self, body, body_appearance):
        """Only the ones that do not look like the rest of the body. Returns
        None when they are too many to be read."""
        if body.faces.count > MAX_LOOK_FACES:
            return None
        descriptions = []

        for index, face in enumerate(body.faces):
            appearance = read(face, 'appearance')

            if appearance and appearance.name != body_appearance:
                descriptions.append({
                    'appearance': self.add_appearance(appearance),
                    'face': describe_face(face),
                })
            if index % 50 == 0:
                adsk.doEvents()
        return descriptions

    def add_appearance(self, appearance):
        if not appearance:
            return None
        name = appearance.name

        if name not in self.appearances:
            self.appearances[name] = {
                'name': name,
                'color': to_json(read(appearance, 'color')),
                'hasTexture': read(appearance, 'hasTexture'),
                'properties': describe_properties(
                    read(appearance, 'appearanceProperties')
                ),
            }
        return name

    def add_material(self, material):
        if not material:
            return None
        name = material.name

        if name not in self.materials:
            self.materials[name] = {
                'name': name,
                'appearance': self.add_appearance(
                    read(material, 'appearance')
                ),
                'properties': describe_properties(
                    read(material, 'materialProperties')
                ),
            }
        return name


def describe_properties(properties):
    """Without the textures, which are files of Fusion."""
    core = adsk.core
    descriptions = []

    for item in properties or []:
        if isinstance(
            item, (core.AppearanceTextureProperty, core.FilenameProperty)
        ):
            continue
        value = to_json(read(item, 'value'))
        units = read(item, 'units')

        if value is not None:
            descriptions.append({
                'id': item.id,
                'value': value,
                **({'units': units} if units else {}),
            })
    return descriptions


def describe_occurrence(occurrence):
    return {
        'name': occurrence.name,
        'component': occurrence.component.name,
        'isGrounded': read(occurrence, 'isGrounded'),
        'isVisible': read(occurrence, 'isLightBulbOn'),
        'transform': to_json(read(occurrence, 'transform2')),
    }


def describe_body(body):
    """Enough to check that a body rebuilt elsewhere is the same."""
    return {
        **describe_owner(body),
        'isSolid': body.isSolid,
        'isVisible': read(body, 'isLightBulbOn'),
        'area': to_json(read(body, 'area')),
        'volume': to_json(read(body, 'volume')),
        'boundingBox': to_json(
            read(body, 'preciseBoundingBox') or read(body, 'boundingBox')
        ),
        'edgeCount': body.edges.count,
        'faceCount': body.faces.count,
    }


def describe_edge(edge):
    evaluator = edge.evaluator
    is_bounded, start, end = evaluator.getParameterExtents()
    middle = (
        evaluator.getPointAtParameter((start + end) / 2)[1]
        if is_bounded
        else edge.pointOnEdge
    )
    return {
        'type': 'BRepEdge',
        'body': describe_owner(edge.body),
        'geometry': to_json(edge.geometry),
        'length': to_json(edge.length),
        'middle': to_json(middle),
        'start': to_json(read(read(edge, 'startVertex'), 'geometry')),
        'end': to_json(read(read(edge, 'endVertex'), 'geometry')),
    }


def describe_face(face):
    point = face.pointOnFace
    has_normal, normal = face.evaluator.getNormalAtPoint(point)

    return {
        'type': 'BRepFace',
        'body': describe_owner(face.body),
        'geometry': to_json(face.geometry),
        'area': to_json(face.area),
        'centroid': to_json(face.centroid),
        'point': to_json(point),
        # Points out of the body, unlike the one of the geometry
        'normal': to_json(normal) if has_normal else None,
        'boundingBox': to_json(face.boundingBox),
        'loops': [
            {
                'isOuter': loop.isOuter,
                'edges': [to_json(edge.geometry) for edge in loop.edges],
            }
            for loop in read(face, 'loops') or []
        ],
    }


def describe_vertex(vertex):
    return {
        'type': 'BRepVertex',
        'body': describe_owner(vertex.body),
        'geometry': to_json(vertex.geometry),
    }


# Any object


def describe(entity, ids=None, skipped=frozenset(SKIPPED_PROPERTIES), depth=0):
    """Reads every property. Returns them with the ones that failed."""
    values = {}
    errors = {}

    for name in get_property_names(type(entity)):
        if name in skipped:
            continue
        try:
            value = getattr(entity, name)
            values[name] = to_json(
                value, ids, depth, get_enum(type(entity), name)
            )
        except Exception as error:  # Fusion raises RuntimeError, SWIG others
            errors[name] = str(error).strip()

    return values, errors


def describe_owner(entity):
    """Where to find a sketch, a feature or a body, rather than what it is."""
    component = read(entity, 'parentComponent') or read(entity, 'component')
    occurrence = read(entity, 'assemblyContext')
    index = read(read(entity, 'timelineObject'), 'index')

    return {
        'type': get_type(entity),
        'name': read(entity, 'name'),
        **({'component': component.name} if component else {}),
        **({'occurrence': occurrence.fullPathName} if occurrence else {}),
        **({'index': index} if index is not None else {}),
    }


def describe_parameter(parameter):
    return {
        'name': parameter.name,
        'expression': parameter.expression,
        'value': to_json(read(parameter, 'value')),
        'unit': parameter.unit,
        **({'comment': parameter.comment} if parameter.comment else {}),
    }


def describe_sketch_entity(entity, ids):
    """The id alone when the entity is in the sketch being described."""
    sketch = entity.parentSketch

    if ids and ids.sketch == sketch:
        return ids.get(entity) or {'type': get_type(entity)}
    return {
        'type': get_type(entity),
        'sketch': describe_owner(sketch),
        'id': SketchIds(sketch).get(entity),
        # In the space of the component
        'geometry': to_json(read(entity, 'worldGeometry')),
    }


def to_json(value, ids=None, depth=0, enum=None):
    core = adsk.core
    fusion = adsk.fusion

    if enum and isinstance(value, int):
        return get_enum_name(enum, value)
    if value is None or isinstance(value, (bool, int, str)):
        return value
    if isinstance(value, float):
        # Without any negative zero
        return round(value, DECIMALS) + 0.0
    if isinstance(value, (core.Point3D, core.Vector3D)):
        return [to_json(value.x), to_json(value.y), to_json(value.z)]
    if isinstance(value, (core.Point2D, core.Vector2D)):
        return [to_json(value.x), to_json(value.y)]
    if isinstance(value, core.Matrix3D):
        return [to_json(cell) for cell in value.asArray()]
    if isinstance(value, core.Color):
        return [value.red, value.green, value.blue, value.opacity]
    if isinstance(value, core.BoundingBox3D):
        return {
            'min': to_json(value.minPoint),
            'max': to_json(value.maxPoint),
        }
    if isinstance(value, (core.Curve3D, core.Surface, core.InfiniteLine3D)):
        return {'type': get_type(value), **describe(value)[0]}
    if isinstance(value, fusion.Parameter):
        return describe_parameter(value)
    if isinstance(value, fusion.BRepEdge):
        return describe_edge(value)
    if isinstance(value, fusion.BRepFace):
        return describe_face(value)
    if isinstance(value, fusion.BRepVertex):
        return describe_vertex(value)
    if isinstance(value, fusion.BRepBody):
        return describe_body(value)
    if isinstance(value, fusion.Profile):
        return describe_profile(value, ids)
    if isinstance(value, fusion.SketchEntity):
        return describe_sketch_entity(value, ids)
    if isinstance(value, fusion.SketchDimension):
        return {
            'type': get_type(value),
            'parameter': to_json(read(value, 'parameter')),
        }
    if isinstance(
        value,
        (
            fusion.ConstructionAxis,
            fusion.ConstructionPlane,
            fusion.ConstructionPoint,
        ),
    ):
        return {
            **describe_owner(value),
            'geometry': to_json(value.geometry),
        }
    if isinstance(value, (fusion.Feature, fusion.Occurrence, fusion.Sketch)):
        return describe_owner(value)
    if isinstance(value, fusion.Component):
        return {'type': 'Component', 'name': value.name}
    if hasattr(value, '__iter__') or hasattr(value, 'item'):
        return [to_json(item, ids, depth) for item in value]

    name = get_type(value)

    if depth < MAX_DEPTH and NESTED_TYPES.search(name):
        values, errors = describe(value, ids, depth=depth + 1)
        return {
            'type': name,
            **values,
            **({'errors': errors} if errors else {}),
        }
    return {'type': name}


def get_enum(entity_type, name):
    """The API gives numbers, their meaning is only in its annotations."""
    getter = getattr(entity_type, f'_get_{name}', None)
    annotation = getattr(getter, '__annotations__', {}).get('return')
    match = re.fullmatch(r'adsk\.(core|fusion)\.(\w+)', str(annotation))
    enum = match and getattr(getattr(adsk, match[1]), match[2], None)

    return enum if enum and not hasattr(enum, 'classType') else None


def get_enum_name(enum, value):
    return next(
        (
            name
            for name, number in vars(enum).items()
            if not name.startswith('_') and number == value
        ),
        value,
    )


def get_property_names(entity_type):
    return [
        name
        for name in dir(entity_type)
        if not name.startswith('_')
        and isinstance(getattr(entity_type, name), property)
    ]


def get_type(entity):
    return type(entity).__name__


def call(function):
    try:
        return function()
    except Exception:  # Same as below
        return None


def read(entity, name):
    """Returns None when there is no such property, or not for this entity."""
    try:
        return getattr(entity, name, None)
    except Exception:  # Fusion raises RuntimeError, SWIG others
        return None
