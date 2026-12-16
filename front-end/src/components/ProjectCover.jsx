import { useState } from 'react'
import './ProjectCover.css'

export default function ProjectCover({ src, className, alt = '' }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const image = src?.trim()

  return (
    <span className={`project-cover ${className}`}>
      {image && image !== failedSrc ? (
        <img src={image} alt={alt} onError={() => setFailedSrc(image)} />
      ) : (
        <span aria-hidden="true">👾</span>
      )}
    </span>
  )
}
