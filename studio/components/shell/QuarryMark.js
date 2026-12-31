// The studio's mark: three cut blocks stepping up, like a quarry face.
export default function QuarryMark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true" className="shrink-0">
      <rect x="1" y="19" width="28" height="10" rx="2.5" fill="#57d0c0" />
      <rect x="10.5" y="10" width="18.5" height="7.5" rx="2.5" fill="#57d0c0" opacity="0.72" />
      <rect x="20" y="1" width="9" height="7.5" rx="2.5" fill="#57d0c0" opacity="0.45" />
    </svg>
  );
}
