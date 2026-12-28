import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  width?: number;
  displayValue?: boolean;
  fontSize?: number;
  className?: string;
}

/**
 * Renders a real, ISO/IEC 15417 scannable Code 128 linear barcode as SVG.
 */
export function BarcodeSvg({
  value,
  height = 38,
  width = 1.6,
  displayValue = true,
  fontSize = 11,
  className = '',
}: BarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const el = svgRef.current;
    const clean = (value || '').trim();
    if (!el || !clean) return;
    try {
      JsBarcode(el, clean, {
        format: 'CODE128',
        lineColor: '#000000',
        background: '#FFFFFF',
        width,
        height,
        displayValue,
        font: 'monospace',
        fontSize,
        fontOptions: 'bold',
        margin: 6,
      });
    } catch {
      // Ignore invalid barcode characters gracefully
    }
  }, [value, height, width, displayValue, fontSize]);

  if (!value.trim()) return null;

  return <svg ref={svgRef} className={className} aria-label={`Barcode ${value}`} />;
}
