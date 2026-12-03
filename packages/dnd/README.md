# @weekwise/dnd

A small store over native HTML drag and drop. It has no runtime dependencies besides
`use-sync-external-store` for the optional React bindings, and does not depend on the calendar.

## Vanilla

```ts
import { createDragAndDropApi } from "@weekwise/dnd";

const dnd = createDragAndDropApi();
const { registerRootElement, registerDragSource, registerDropTarget } = dnd.getState();

// one root element per store: it tracks the drag session
const unregisterRoot = registerRootElement(root);

source.draggable = true;
registerDragSource(source, {
  getItems: () => [{ "text/plain": "hello" }],
  getAllowedDropOperations: () => ["move"],
  onDragEnd: (e) => console.log(e.dropOperation),
});

registerDropTarget(target, {
  data: { id: "target" },
  getDropOperation: (types) => (types.has("text/plain") ? "move" : "cancel"),
  onDrop: async ({ items }) => {
    const item = items.find((item) => item.kind === "text");
    if (item) console.log(await item.getText("text/plain"));
  },
});

dnd.subscribe((state) => {
  console.log(state.draggable.isDragging, [...state.droppable.dropTargets.values()]);
});
```

Every `register*` call returns a function that removes the listeners.

## React

```tsx
import { createDragAndDropApi } from "@weekwise/dnd";
import { DragAndDropContext, useDragAndDrop } from "@weekwise/dnd/react";

function Root({ children }) {
  const [dnd] = useState(createDragAndDropApi);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => dnd.getState().registerRootElement(ref.current), [dnd]);

  return (
    <DragAndDropContext.Provider value={dnd}>
      <div ref={ref}>{children}</div>
    </DragAndDropContext.Provider>
  );
}

function Target() {
  // re-renders only when the selected slice changes (shallow comparison)
  const { register, isOver } = useDragAndDrop(({ registerDropTarget, isOver }) => ({
    register: registerDropTarget,
    isOver,
  }));
  // ...
}
```

The store also keeps an overlay `transform` (`setTransform` / `getTransform`) for drawing
your own drag preview: the native drag image is replaced by a transparent pixel.
