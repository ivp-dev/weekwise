import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import PointerPopover from "../src/components/pointer-popover";

describe("PointerPopover", () => {
  it("renders children and offsets the position by 20px", () => {
    const { container } = render(<PointerPopover coordinates={{ x: 10, y: 20 }}>Preview</PointerPopover>);

    const element = container.querySelector("span");
    expect(element).toBeInTheDocument();
    expect(element?.textContent).toBe("Preview");
    expect(element?.style.top).toBe("calc(40px)");
    expect(element?.style.left).toBe("calc(30px)");
  });

  it("renders without coordinates", () => {
    const { container } = render(<PointerPopover>Preview</PointerPopover>);

    const element = container.querySelector("span");
    expect(element?.textContent).toBe("Preview");
    expect(element?.style.top).toBe("");
    expect(element?.style.left).toBe("");
  });
});
