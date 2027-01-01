import { SVGProps } from 'react';

export function ThetaLogo(props: SVGProps<SVGSVGElement> & { size?: number }) {
  const { size = 32, ...rest } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...rest}
    >
      {/* Cursive theta bowl - organic oval, slightly hand-drawn */}
      <path
        d="M 16 5
           C 22 5, 26 10, 27 16
           C 27 22, 22 27, 16 27
           C 10 27, 5 22, 4 16
           C 4 10, 10 5, 16 5 Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="1"
      />
      {/* Cursive cross stroke - single sweeping line like ϑ */}
      <path
        d="M 4 14
           C 8 12, 12 16, 16 14
           C 20 12, 24 16, 27 14"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
        opacity="1"
      />
      {/* Inner accent - subtle flourish */}
      <path
        d="M 12 15
           Q 14 14, 16 15"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.5"
      />
    </svg>
  );
}

export default ThetaLogo;
