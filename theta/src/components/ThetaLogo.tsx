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
      <defs>
        <linearGradient id="thetaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#00d4ff" />
          <stop offset="100%" stopColor="#00d9a5" />
        </linearGradient>
      </defs>
      <path
        d="M 16 6
           C 21 6, 26 10, 27 16
           C 28 22, 23 28, 17 30
           C 11 32, 6 28, 5 22
           C 4 16, 8 10, 12 8
           C 15 7, 16 6, 16 6 Z"
        stroke="url(#thetaGrad)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="0.95"
      />
      <path
        d="M 9 16
           C 11 15, 14 17, 16 16
           C 18 15, 21 17, 23 16"
        stroke="url(#thetaGrad)"
        strokeWidth="2.8"
        strokeLinecap="round"
        fill="none"
        opacity="1"
      />
      <path
        d="M 12 16
           C 13 15.5, 15 16.5, 16 16"
        stroke="url(#thetaGrad)"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
        opacity="0.45"
      />
    </svg>
  );
}

export default ThetaLogo;
