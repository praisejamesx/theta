import { SVGProps } from 'react';

/**
 * theta — the calligraphic ϑ mark.
 * Drawn from the Palatino italic theta symbol: a looped upper bowl, a
 * descending right stem, a wavy left foot and a long sweeping crossbar.
 * The slight stroke rounds and thickens the hairlines so it stays legible
 * at small sizes (13–30px).
 */
export function ThetaLogo(props: SVGProps<SVGSVGElement> & { size?: number }) {
  const { size = 28, ...rest } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...rest}
    >
      <path
        d="M5.13 21.58 4.86 21.27 4.88 20.95Q8.44 17.66 10.01 17.66Q10.6 17.66 10.94 18.09Q11.28 18.53 11.44 20.03Q12.01 25.07 12.7 27.04Q13.38 29 15.18 29Q17.25 29 19.41 26.37Q21.58 23.75 22.7 19.27Q17.57 17.94 14.18 15.05Q10.79 12.16 10.79 8.5Q10.79 5.48 12.93 3.24Q15.08 1 18 1Q21.35 1 23.43 4.06Q25.5 7.11 25.5 12.65Q25.5 15.12 24.87 17.57Q25.54 17.72 27.01 17.86L27.14 18.21Q25.83 19.21 24.22 19.82Q22.31 25.13 19.31 28.07Q16.31 31 13.24 31Q11.81 31 11.09 30.46Q10.36 29.92 10.02 28.9Q9.69 27.87 9.22 25.13Q8.77 22.56 8.42 21.47Q8.07 20.37 7.38 20.37Q7.09 20.37 6.8 20.51Q6.52 20.64 5.43 21.6ZM23.09 17.1Q23.19 15.8 23.19 14.88Q23.19 8.81 21.09 5.68Q18.98 2.55 16.53 2.55Q14.94 2.55 13.78 3.7Q12.63 4.84 12.63 6.52Q12.63 8.87 14.81 11.44Q17 14.02 23.09 17.1Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.34"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default ThetaLogo;
