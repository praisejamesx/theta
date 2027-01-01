import { SVGProps } from 'react';

export function ThetaLogo(props: SVGProps<SVGSVGElement> & { size?: number }) {
  const { size = 30, ...rest } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...rest}
    >
      {/* Handwritten bowl - variable width, imperfect calligraphic stroke */}
      <path
        d="M 11 8
           C 14 6, 19 5, 23 7
           C 26 9, 28 13, 29 17
           C 30 21, 28 25, 24 28
           C 20 30, 15 30, 11 28
           C 7 26, 5 22, 4 18
           C 3 14, 5 10, 8 8
           C 10 7, 11 8, 11 8 Z"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="1"
      />
      {/* Handwritten cross stroke - sweeping calligraphic curve, tapered */}
      <path
        d="M 7 16
           C 10 14, 14 18, 17 16
           C 20 14, 24 18, 27 16"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        fill="none"
        opacity="1"
      />
      {/* Inner swirl - calligraphic flourish */}
      <path
        d="M 12 16
           Q 14 15, 16 16
           Q 18 17, 17 16"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.45"
      />
    </svg>
  );
}

export default ThetaLogo;
