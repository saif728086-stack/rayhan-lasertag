/* World-anchored aiming math for solo drones.
   A drone lives at a fixed world bearing (azimuth, deg clockwise from north)
   + elevation (deg above horizon). The phone reports its camera heading/pitch
   from DeviceOrientation. Projecting bearing-vs-heading means turning the
   phone toward the drone brings it into view; turning away pushes it
   off-screen — it never just slides around inside the screen.
   Shared by browser (window.Aim) and Node unit tests (module.exports). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Aim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;

  // Wrap angle to (-180, 180]
  function norm180(deg) {
    let d = ((deg % 360) + 360) % 360;
    return d > 180 ? d - 360 : d;
  }

  /* Camera heading (bearing, deg clockwise from north) + pitch (deg, +up)
     from DeviceOrientation alpha/beta/gamma (intrinsic Z-X-Y rotations,
     Earth frame x=east, y=north, z=up; rear camera looks along device -z). */
  function headingPitchFromOrientation(alpha, beta, gamma) {
    if (alpha == null || beta == null || gamma == null) return null;
    const a = alpha * D2R, b = beta * D2R, g = gamma * D2R;
    // R = Rz(a) * Rx(b) * Ry(g); forward = R * (0,0,-1)
    // Ry(g)*(0,0,-1) = (-sin g, 0, -cos g)
    // Rx(b) applied: y' = -sin b * (-cos g)?? compute directly:
    const x1 = -Math.sin(g), y1 = 0, z1 = -Math.cos(g);
    const x2 = x1;
    const y2 = y1 * Math.cos(b) - z1 * Math.sin(b);
    const z2 = y1 * Math.sin(b) + z1 * Math.cos(b);
    const east = x2 * Math.cos(a) - y2 * Math.sin(a);
    const north = x2 * Math.sin(a) + y2 * Math.cos(a);
    const up = z2;
    const heading = ((Math.atan2(east, north) * R2D) + 360) % 360;
    const pitch = Math.asin(Math.max(-1, Math.min(1, up))) * R2D;
    return { heading, pitch };
  }

  /* Project a world-anchored target to screen pixels.
     opts: heading, pitch (phone), bearing, elevation (target),
           width, height, fovH (deg, default 60), crossY (fraction, default .44)
     Returns {x, y, relAz, relEl, visible, arrowAngle}
     relAz > 0 = target is to the RIGHT of where the phone points.
     arrowAngle = CSS rotation deg for an edge arrow (0 = pointing right). */
  function projectTarget(o) {
    const fovH = o.fovH || 60;
    const crossY = o.crossY != null ? o.crossY : 0.44;
    const fovV = 2 * Math.atan(Math.tan(fovH / 2 * D2R) * o.height / o.width) * R2D;
    const relAz = norm180(o.bearing - o.heading);
    const relEl = (o.elevation || 0) - (o.pitch || 0);
    const cx = o.width / 2, cy = o.height * crossY;
    // Perspective projection (tan), not linear slide
    const x = cx + Math.tan(relAz * D2R) / Math.tan(fovH / 2 * D2R) * (o.width / 2);
    const y = cy - Math.tan(relEl * D2R) / Math.tan(fovV / 2 * D2R) * (o.height / 2);
    const margin = 40;
    const visible = Math.abs(relAz) < 90 && x > -margin && x < o.width + margin &&
                    y > -margin && y < o.height + margin;
    // Direction from crosshair toward target, for the edge arrow.
    // Behind the player (|relAz|>90) still points left/right correctly.
    let dx = Math.sin(relAz * D2R), dy = -Math.sin(relEl * D2R);
    if (Math.abs(relAz) > 90) dy = Math.abs(dy) < 0.25 ? 0.25 : dy; // nudge: turn around
    const arrowAngle = Math.atan2(dy, dx) * R2D;
    return { x, y, relAz, relEl, visible, arrowAngle, fovV };
  }

  // Smooth a heading (circular low-pass) to calm sensor jitter.
  function smoothHeading(prev, next, k) {
    if (prev == null) return next;
    const d = norm180(next - prev);
    return ((prev + d * (k == null ? 0.25 : k)) % 360 + 360) % 360;
  }

  return { norm180, headingPitchFromOrientation, projectTarget, smoothHeading };
});
