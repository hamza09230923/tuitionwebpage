/* eslint-disable react/prop-types */

function BrandMark({ className = '', ...props }) {
  return <img className={`brand-mark ${className}`.trim()} src="/myschola-logo.png" alt="" aria-hidden="true" {...props} />
}

export default BrandMark
