import { useId } from 'react';
import type { GoogleRequirementLevel } from '@/lib/merchant-feed';

/**
 * Ícones de exigência da especificação de dados do produto do Google
 * (https://support.google.com/merchants/answer/7052112), redesenhados a partir dos SVGs da página.
 */
const EXCLAMATION = (
  <>
    <path d="M135.53,231.63a19.71,19.71,0,0,1-6-14.47,19.32,19.32,0,0,1,6-14.35,20.74,20.74,0,0,1,28.94,0,19.32,19.32,0,0,1,6,14.35,20.47,20.47,0,0,1-34.94,14.47Z" />
    <path d="M150,62.38h0a15.87,15.87,0,0,1,15.88,15.87v84.89A15.88,15.88,0,0,1,150,179h0a15.88,15.88,0,0,1-15.88-15.88V78.25A15.87,15.87,0,0,1,150,62.38Z" />
  </>
);

const RIGHT_ARROW =
  'M180.18,143.44a66.69,66.69,0,0,0-13,22.17,77.21,77.21,0,0,0-4.41,26v33.28c0,3.12-2,12.84-12.86,12.84-5.74,0-12.78-3.59-12.78-12.88V191.58A102.86,102.86,0,0,1,143.07,157a92.27,92.27,0,0,1,18-30.61,86.36,86.36,0,0,1,30.19-21.9A97.85,97.85,0,0,1,220,97a2.09,2.09,0,0,0,1.89-2.08V77a2.1,2.1,0,0,1,3.15-1.81l55.69,32.15a2.1,2.1,0,0,1,0,3.64l-55.69,32.16a2.1,2.1,0,0,1-3.15-1.82V125a2.09,2.09,0,0,0-2.38-2.08A70.22,70.22,0,0,0,201.49,128,61,61,0,0,0,180.18,143.44Z';

const LEFT_ARROW =
  'M19.23,107.38,74.92,75.23A2.1,2.1,0,0,1,78.07,77V95A2.09,2.09,0,0,0,80,97a97.85,97.85,0,0,1,28.83,7.51A86.36,86.36,0,0,1,139,126.44a92.21,92.21,0,0,1,18,30.62,102.8,102.8,0,0,1,5.89,34.55V219a5.51,5.51,0,0,1-5.5,5.51H142.71a5.54,5.54,0,0,1-5.53-5.53V191.61a77.21,77.21,0,0,0-4.41-26,66.69,66.69,0,0,0-13-22.17A61.1,61.1,0,0,0,98.51,128a70.35,70.35,0,0,0-18-5.08A2.1,2.1,0,0,0,78.07,125v16.34a2.1,2.1,0,0,1-3.15,1.82L19.23,111A2.1,2.1,0,0,1,19.23,107.38Z';

const GREEN = '#34a853';
const YELLOW = '#ffb900';
const PALE_YELLOW = '#ffeebc';

export function GoogleRequirementIcon({
  level,
  className = 'h-4 w-4',
}: {
  level: GoogleRequirementLevel;
  className?: string;
}) {
  const clipId = useId();
  return (
    <svg
      viewBox="0 0 300 300"
      className={className}
      aria-hidden="true"
      focusable="false"
      data-level={level}
    >
      {level === 'required' && (
        <>
          <circle cx="150" cy="150" r="150" fill={GREEN} />
          <g fill="#fff">{EXCLAMATION}</g>
        </>
      )}
      {level === 'dependent' && (
        <>
          <defs>
            <clipPath id={clipId}>
              <path d="M150,300A150,150,0,0,1,150,0Z" />
            </clipPath>
          </defs>
          <circle cx="150" cy="150" r="150" fill={YELLOW} />
          <path d={RIGHT_ARROW} fill={PALE_YELLOW} />
          <path d="M150,300A150,150,0,0,1,150,0Z" fill={GREEN} />
          <g fill="#fff" clipPath={`url(#${clipId})`}>
            {EXCLAMATION}
          </g>
        </>
      )}
      {level === 'optional' && (
        <>
          <circle cx="150" cy="150" r="150" fill={YELLOW} />
          <path d={LEFT_ARROW} fill="#fff" />
          <path d={RIGHT_ARROW} fill={PALE_YELLOW} />
        </>
      )}
    </svg>
  );
}
