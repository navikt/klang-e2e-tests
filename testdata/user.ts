export interface User {
  id: string;
  firstName: string;
  lastName: string;
}

export const TEST_USER: User = {
  id: '17907898091',
  firstName: 'AKTUELL',
  lastName: 'PAUSEFISK',
};

/** A second user, who must not have access to TEST_USER's cases. */
export const FALSK_ONKEL: User = {
  id: '17887799784',
  firstName: 'FALSK',
  lastName: 'ONKEL',
};
