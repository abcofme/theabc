// Фильтр только для декораций катка. Снежинки и тёплые цвета персонажа остаются прежними.
export default function RinkTint() {
  return <svg width="0" height="0" className="absolute" aria-hidden="true">
    <defs>
      <filter id="rink-ice" colorInterpolationFilters="sRGB">
        <feColorMatrix in="SourceGraphic" type="matrix" result="cool"
          values="0 -1.6 1.6 0 0   0 0 0 0 0   0 -.2 .2 0 0   0 0 0 1 0" />
        <feComposite in="SourceGraphic" in2="cool" operator="arithmetic" k2="1" k3="-1" k4="0" result="base" />
        <feColorMatrix in="SourceGraphic" type="matrix" result="green"
          values="0 0 0 0 0   0 -.65 .65 0 0   0 0 0 0 0   0 0 0 1 0" />
        <feComposite in="base" in2="green" operator="arithmetic" k2="1" k3="1" />
      </filter>
    </defs>
  </svg>;
}
