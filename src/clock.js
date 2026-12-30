// Ten real minutes per city hour. Movement, jobs and timetables use dt directly.
export const cityHour = (hour, dt) => (hour + dt / 600) % 24
