import { productIconSvg } from "../lib/productIcons";

interface ProductIconProps {
  name: string;
  category?: string | null;
  size?: number;
  wash?: boolean;
  className?: string;
}

export function ProductIcon({ name, category, size = 20, wash = true, className }: ProductIconProps) {
  const svg = productIconSvg(name, { size, category, wash });
  return (
    <span
      className={className ? `product-icon ${className}` : "product-icon"}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
