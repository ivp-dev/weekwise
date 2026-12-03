import type { SVGProps } from "react";

export default function ChevronIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      height="12"
      viewBox="0 0 13 12"
      width="13"
      {...props}
    >
      <path
        d="M1.77498 2.29504L6.35498 6.87504L10.945 2.29504L12.355 3.70504L6.35498 9.70504L0.35498 3.70504L1.77498 2.29504Z"
        fill="currentColor"
      />
    </svg>
  );
}