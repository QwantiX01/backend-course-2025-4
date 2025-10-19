const { isValidPort, isValidIpAddress } = require("./validationUtilities");
const { program } = require("commander");
const fs = require("fs");
const fsa = require("fs").promises;
const path = require("path");
const http = require("http");
const { XMLParser, XMLBuilder, XMLValidator } = require("fast-xml-parser");
const commands = [
  {
    flags: "-i, --input <path>",
    description: "Path to the input file in JSON format.",
    errorMessage: "Cannot find input file",
    optional: false,
  },
  {
    flags: "-h, --host <address>",
    description: "IP address or host for the HTTP server.",
    errorMessage: null,
    optional: false, // TODO: true
  },
  {
    flags: "-p, --port <number>",
    description: "Potr for the HTTP server.",
    errorMessage: null,
    optional: false, // TODO: true
  },
  {
    flags: "--defaults",
    description:
      "Sets the host address to '0.0.0.0' and the port to 8080. -h, -p will be ignored",
    errorMessage: null,
    optional: true,
  },
];

// Command parser
commands.forEach((command) => {
  command.optional
    ? program.option(command.flags, command.description)
    : program.requiredOption(command.flags, command.description);
});

// Error handler
program.configureOutput({
  outputError: (originalError) => {
    let isCustomError = false;

    // Check for custom error
    commands.forEach((command) => {
      if (originalError.includes(command.flags)) {
        isCustomError = true;
        console.error(
          command.errorMessage
            ? command.errorMessage
            : `Please specify requied option: [${command.flags}]`
        );
      }
    });

    // Print original error
    !isCustomError && console.error(originalError);
  },
});

const options = program.parse().opts();

let validHost, validPort, validInputPath;

// Validation
// host address validation
if (!isValidIpAddress(options.host)) {
  console.error(`Host: [${options.host}] is not valid ip address`);
  return;
}
validHost = options.host;

// port validation
if (!isValidPort(options.port)) {
  console.error(
    `Port: [${options.port}] is not a port. HTTP server port must be between 0 to 65535`
  );
  return;
}
validPort = Number(options.port);

// file existance validation
if (!fs.existsSync(path.resolve(options.input))) {
  console.error(`Input file with path: [${options.input}] does not exist.`);
  return;
}
validInputPath = path.resolve(options.input);

// Configuration
const serverHost = options.defeults ? "0.0.0.0" : validHost;
const serverPort = options.defeults ? 8080 : validPort;

// Runtime
const readAndValidateFileAsync = async (path) => {
  try {
    let fileContent;
    fileContent = await fsa.readFile(path, {
      encoding: "utf-8",
    });

    const buffer = Buffer.from(fileContent);
    const decoder = new TextDecoder("UTF-8");
    const data = decoder.decode(buffer);
    return JSON.parse(data);
  } catch (error) {
    return null;
  }
};

const requestHandler = async (req, res) => {
  const fileContent = await readAndValidateFileAsync(validInputPath);
  if (!fileContent) {
    res.statusCode = 400; // Bad Request
    res.end("Corrupted JSON file");
  }
  const queryOpts = new Map();

  let urlParts = req.url.split("?");
  if (urlParts.length > 1) {
    urlParts[1].split("&").map((pair) => {
      const keyValue = pair.split("=");
      queryOpts.set(keyValue[0], keyValue[1]);
    });
  }

  const requestedData = fileContent
    .filter(
      (x) =>
        !queryOpts.has("min_rainfall") ||
        x.Rainfall > Number(queryOpts.get("min_rainfall"))
    )
    .map((x) => {
      const obj = { pressure3pm: x.Pressure3pm, rainfall: x.Rainfall };

      if (queryOpts.has("humidity") && Boolean(queryOpts.get("humidity")))
        obj.humidity = x.Humidity3pm;

      return obj;
    });

  const xmlOptions = {
    arrayNodeName: "record",
    format: true,
  };

  const builder = new XMLBuilder(xmlOptions);
  let xmlDataStr = builder.build(requestedData);

  res.statusCode = 200; // OK
  res.end(xmlDataStr); // XML data
};

// Run
const server = http.createServer(requestHandler);
server.listen(serverPort, serverHost);
