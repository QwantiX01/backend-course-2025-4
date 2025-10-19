export const isValidIpAddress = (address) => {
  const ipRegex = /^(((?!25?[6-9])[12]\d|[1-9])?\d\.?\b){4}$/;
  return ipRegex.test(address);
};

export const isValidPort = (port) => {
  const numberPort = Number(port);
  return numberPort !== NaN && numberPort >= 0 && numberPort <= 65535;
};
