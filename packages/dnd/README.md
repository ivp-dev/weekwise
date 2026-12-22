# @weekwise/dnd

A small store over native HTML drag and drop, or over pointer events. It handles the awkward parts of the browser
API (enter/leave counting across child elements, drop operations and modifier keys,
`DataTransfer` reading and writing, files and directories, a source removed mid-drag) and
exposes the drag session as state you can subscribe to.

It is the drag and drop of the weekwise calendars, which drag their events with it, and it
shares their constants and geometry from `@weekwise/core`. It needs no framework; React bindings are in the `@weekwise/dnd/react` subpath.

```bash
npm install @weekwise/dnd
```

## How it works

A store has one **root element** that contains every **drag source** and **drop target**
registered with it. The root tracks the drag session; sources and targets only need to be
somewhere inside it. Several stores can live on one page, each with its own root.

Every `register*` function returns a function that removes its listeners.

## Vanilla

```ts
import { createDragAndDropApi } from "@weekwise/dnd";

const dnd = createDragAndDropApi();
const { registerRootElement, registerDragSource, registerDropTarget } = dnd.getState();

const unregisterRoot = registerRootElement(root);

source.draggable = true;
registerDragSource(source, {
  getItems: () => [{ "text/plain": "hello" }],
  getAllowedDropOperations: () => ["move"],
  onDragEnd: (e) => console.log(e.dropOperation), // "cancel" if nothing accepted the drop
});

registerDropTarget(target, {
  data: { id: "target" },
  getDropOperation: (types) => (types.has("text/plain") ? "move" : "cancel"),
  onDrop: async ({ items }) => {
    const item = items.find((item) => item.kind === "text");
    if (item) console.log(await item.getText("text/plain"));
  },
});

dnd.subscribe((state, prevState) => {
  console.log(state.draggable.isDragging, [...state.droppable.dropTargets.values()]);
});
```

## React

```tsx
import { useEffect, useRef, useState } from "react";
import { createDragAndDropApi } from "@weekwise/dnd";
import { DragAndDropContext, useDragAndDrop } from "@weekwise/dnd/react";

function Root({ children }: { children: React.ReactNode }) {
  const [dnd] = useState(createDragAndDropApi);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) {
      return dnd.getState().registerRootElement(ref.current);
    }
  }, [dnd]);

  return (
    <DragAndDropContext.Provider value={dnd}>
      <div ref={ref}>{children}</div>
    </DragAndDropContext.Provider>
  );
}

function Target() {
  const ref = useRef<HTMLDivElement>(null);
  // re-renders only when the selected slice changes (shallow comparison by default)
  const { register, isOver } = useDragAndDrop(({ registerDropTarget, isOver }) => ({
    register: registerDropTarget,
    isOver: isOver(ref.current),
  }));

  useEffect(() => {
    if (ref.current) {
      return register(ref.current, { data: {}, onDrop: (e) => console.log(e.items) });
    }
  }, [register]);

  return <div ref={ref} data-over={isOver} />;
}
```

`useDragAndDrop(selector, equalityFn?)` reads the store from the nearest
`DragAndDropContext` (`useDragAndDropContext()` returns the store itself) and throws when
there is none. React is an optional peer dependency: the root entry point does not import it.

## API

### `createDragAndDropApi(options?)`

| Option | Description |
| --- | --- |
| `input` | `"native"` (default): the browser's drag and drop. `"pointer"`: pointer events. |
| `pointerThreshold` | Pixels the pointer moves before a pointer drag starts. Default `4`. |
| `touchDelay` | Milliseconds a touch holds still before a pointer drag starts. Default `0`. |

A **native** drag can leave the page and carry data to other apps, but the browser draws the
cursor and the drag image, and each browser behaves its own way: CSS cursors do not apply
during the drag, and Safari does not auto-scroll a scrollable element.

A **pointer** drag stays inside the page and behaves the same in every browser: your CSS
cursors apply, and the content can scroll under it. Sources are not `draggable`; the drag
starts once the pointer moves `pointerThreshold` pixels, ends with a drop on release, and is
cancelled by Escape. Drop targets are found under the pointer and get the same events and
the same text items as with native input, so they need no change. A press another gesture
took (its `pointerdown` default prevented, e.g. by a resize handle inside the source) does not
start a drag. With the default `touchDelay` of `0` a touch drags at once: give touch sources
`touch-action: none` so it drags instead of scrolling. With a `touchDelay` (500 is a long press)
a touch scrolls the page as usual and drags only after it holds still that long, as in mobile
apps; the sources keep their touch scrolling.

### `registerDragSource(element, options)`

| Option | Description |
| --- | --- |
| `selector` | Makes the element a container of sources: a drag starts from the element in it that matches, and a press elsewhere in it starts nothing. |
| `getItems(source, point)` | Items being dragged from `source`, the element dragged, grabbed at `point` (where the drag started, in client coordinates). Each item maps types (usually mime types) to string data. |
| `getAllowedDropOperations(source)` | `("move" \| "copy" \| "link")[]`. All of them when omitted. |
| `onDragStart(e)`, `onDragMove(e)` | Pointer position in `e.x`, `e.y` (viewport pixels); the element dragged in `e.source`. |
| `onDragEnd(e)` | Called once per drag, with the operation the drop used in `e.dropOperation`, or `"cancel"`. |

With native input the element itself must be `draggable`. The store offers
`draggable.attributes` to spread on every source: `draggable` as the input needs it, and a
`data-drag-source` marker. A native source must be inside the root element; a pointer source
needs none, as it finds its drop targets under the pointer.

With `selector`, one registration serves a list of any length: the elements can come and go
without registering them one by one, and `e.source`, `getItems(source)` and `isActive(element)`
tell which one is dragged. With native input each of them needs `draggable`.

```ts
registerDragSource(list, {
  selector: ".task",
  getItems: (task) => [{ "application/x-task": task.dataset.id ?? "" }],
});
```

### `registerDropTarget(element, options)`

| Option | Description |
| --- | --- |
| `data` | Any object; published in `droppable.dropTargets` while the drag is over the target. |
| `getDropOperation(types, allowed)` | The operation to accept, or `"cancel"` to refuse. Called when the drag enters and when the allowed operations change (modifier keys). |
| `getDropOperationForPoint(types, allowed, { x, y })` | The same, on every pointer move; takes precedence. |
| `onDropEnter(e)`, `onDropMove(e)`, `onDropExit(e)` | Moving between children of a target is not an exit. |
| `onDrop(e)` | `e.items`: text, file and directory items; `e.dropOperation`: the accepted operation. |

`types.has(type)` tells whether the drag carries the type; pass `DIRECTORY_DRAG_TYPE` to
check for a directory. An operation the source does not allow becomes `"cancel"`;
`pickDropOperation(allowed, preferred)` returns `preferred` when the source allows it, else the
first operation it allows, else `"cancel"`:

```ts
getDropOperation: (types, allowed) => (types.has("text/plain") ? pickDropOperation(allowed, "copy") : "cancel"),
```

#### Drops from elsewhere

A target also takes native drags the store did not start: from another window or app, files
from the desktop, or any `draggable` element of the page that puts its data in `dataTransfer`.
It does so under pointer input too, so one target serves both drags inside the page and drags
into it. The target's `getDropOperation*` decide as for the store's own drags. One that takes
the drag gets `onDropEnter`, `onDropMove`, `onDrop` with readable `e.items`, and `onDropExit`,
and is in `droppable.dropTargets` while the drag is over it; `draggable.isDragging` stays
`false`, as no source of the store is dragged. A drag no target takes is left to the page.

```ts
// a list item of any framework
item.draggable = true;
item.addEventListener("dragstart", (e) => e.dataTransfer?.setData("application/x-task", "task-1"));

registerDropTarget(day, {
  data: { day: "2026-12-18" },
  getDropOperation: (types) => (types.has("application/x-task") ? "copy" : "cancel"),
  onDrop: async ({ items }) => {
    const item = items.find((item) => item.kind === "text");
    if (item) console.log(await item.getText("application/x-task"));
  },
});
```

The data of a drag from elsewhere is readable only on drop: while it moves, the browser shows
its types alone.

### State

`getState()` returns the current state; `subscribe(listener)` calls the listener with the
new and the previous state on every change.

| Field | Description |
| --- | --- |
| `draggable.isDragging` | A drag that started inside the root element is in progress. |
| `draggable.dragTargets` | `Map<element, items>` of the dragged sources, outermost first. |
| `draggable.x`, `draggable.y` | Pointer position during the drag. |
| `droppable.dropTargets` | `Map<element, data>` of the targets under the pointer, outermost first. |
| `droppable.dropOperation` | The operation a drop would perform now, or `"cancel"`. |
| `droppable.allowedOperations` | Bit set of `DROP_OPERATION` flags, after modifier keys. |
| `isDragging()`, `canDrop()`, `isOver(element)`, `isActive(element)` | Shortcuts over the fields above. |
| `cancelDrag()` | Cancels the pointer drag in progress, as Escape does, e.g. when its view goes away. A native drag goes on. |
| `overlay.transform`, `setTransform()`, `getTransform()` | A free-form box (`x`, `y`, `left`, `top`, `width`, `height`) for drawing your own drag preview. |

### `trackPointer(down, threshold, gesture, touchDelay?)`

The pointer gesture under pointer input, for gestures that are not a drag onto drop targets,
such as resizing or drawing. From the press `down`, it starts once the pointer moves
`threshold` pixels. With a `touchDelay` in milliseconds, a touch starts it only after holding
still that long, with a short buzz where the device can; a touch that moves earlier scrolls the
page. Escape cancels it.

```ts
import { blockTouchScroll, trackPointer } from "@weekwise/dnd";

blockTouchScroll(handle);
handle.addEventListener("pointerdown", (down) => {
  trackPointer(down, 4, {
    onStart: () => {}, // return false to give the gesture up
    onMove: (e) => resizeTo(e.clientX),
    onEnd: (e) => commit(e.clientX),
    onCancel: () => revert(), // Escape or a cancelled pointer
  }, 500);
});
```

It returns `abort()`, `refresh()` (runs `onMove` again at the last position, e.g. after the
content scrolled) and `isTracking()`. `gesture.onStop` runs whenever the pointer stops being
followed, whether the gesture started or not.

`blockTouchScroll(element)` stops the page from scrolling, and Android's context menu from
opening, under a touch that has held inside `element`. Call it before the first touch: iOS only
lets a `touchmove` listener prevent scrolling if the listener was there when the touch began. It
returns a function that removes its listeners.

### `createAutoScroller(options?)`

Scrolls the containers of a moved element while the move is held near their edges, faster
closer to them. A container scrolls only toward a side the move has gone since it started, so a
press that begins near an edge does not scroll away under it. Call `update` on every move and
`stop` when the move ends.

```ts
import { getScrollableAncestors } from "@weekwise/core";
import { createAutoScroller, trackPointer } from "@weekwise/dnd";

let tracking;
const scroller = createAutoScroller({ onScroll: () => tracking.refresh() });
const containers = getScrollableAncestors(element);

tracking = trackPointer(down, 4, {
  onMove: (e) => {
    moveTo(e.clientX, e.clientY);
    scroller.update({ pointer: { x: e.clientX, y: e.clientY }, containers });
  },
  onEnd: () => drop(),
  onStop: () => scroller.stop(),
});
```

| Option         | Default         | Description                                                                                         |
| -------------- | --------------- | --------------------------------------------------------------------------------------------------- |
| `acceleration` | `10`            | Pixels scrolled per tick at the very edge.                                                          |
| `activator`    | `"pointer"`     | What has to be near an edge: `"pointer"`, or `"draggableRect"`, the `activeRect` given to `update`. |
| `canScroll`    | —               | `(element) => boolean`: a container it returns `false` for is skipped.                              |
| `interval`     | `5`             | Milliseconds between ticks.                                                                         |
| `order`        | `"treeOrder"`   | Which container is tried first: `"treeOrder"`, the outermost; `"reversedTreeOrder"`, the innermost. |
| `threshold`    | `{x: 0.05, y: 0.05}` | The edge zone, as a fraction of the container's size on each axis.                             |
| `onScroll`     | —               | A container scrolled: the content moved under a pointer that may be still.                          |

`update({ pointer, activeRect?, containers })` takes the scrollable ancestors innermost first, as
`getScrollableAncestors` of `@weekwise/core` returns them. They are measured once, and again when
they resize. A container's edges are inside its CSS `scroll-padding`, given in pixels: with a sticky
header, set `scroll-padding-top` to its height, and the content scrolls before the pointer is over it.

## Notes

- **No native drag image.** The browser's drag ghost is replaced with a transparent pixel;
  draw a preview yourself, for example from `overlay.transform` and the pointer position.
  The pixel loads when the root element is registered: Safari cancels a drag whose image has
  not loaded yet.
- **Drops outside the targets are swallowed** for the duration of a drag, so dropping a link
  or a file elsewhere on the page does not navigate away.
- **A removed source still ends the drag.** Browsers do not fire `dragend` when the source
  element leaves the document mid-drag; the store then ends the drag on drop or on the
  next mouse move, with `dropOperation: "cancel"` if nothing was dropped.
- **Errors:** registering a second root element in one store, or starting a drag from a
  source while the store has no root element, throws. A source outside the root element
  does not start a drag session of the store.
