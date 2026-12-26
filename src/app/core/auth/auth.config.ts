// En producción el proxy del servidor publica frontend y API bajo el mismo dominio.
// ng serve continúa conectándose al backend local para el desarrollo.
export const API_ORIGIN = globalThis.location?.port === '4200' ? 'http://localhost:8081' : '';
export const LOGIN_ENDPOINT = `${API_ORIGIN}/api/auth/login`;
