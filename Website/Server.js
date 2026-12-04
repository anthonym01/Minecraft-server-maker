
const http = require('http');
const fs = require('fs');
const net = require('net');

const port = 8082;//testing port

const minecraftPort = Number(process.env.MINECRAFT_SERVER_PORT || 25565);
const minecraftHost = process.env.MINECRAFT_SERVER_HOST || 'localhost';
//const minecraftHost = process.env.MINECRAFT_SERVER_HOST || '192.168.0.103';

let minecraftServerStatusEngine = {

    encodeVarInt: function (value) {
        // Encode a number as a VarInt (variable-length integer) and return it as a Buffer so it can be read by the Minecraft server.
        const bytes = [];
        do {
            let byte = value & 0x7f;
            value >>>= 7;// Use unsigned right shift to avoid sign extension
            if (value !== 0) byte |= 0x80;
            bytes.push(byte);
        } while (value !== 0);
        return Buffer.from(bytes);
    },
    readVarInt: function (buffer, offset) {
        // Read a VarInt (variable-length integer) from a Buffer starting at the given offset and return an object containing the value and the number of bytes read.
        let value = 0;
        for (let index = 0; index < 5; index++) {
            if (offset + index >= buffer.length) return undefined;
            const byte = buffer[offset + index];
            value |= (byte & 0x7f) << (index * 7);// Use bitwise OR to accumulate the value
            if ((byte & 0x80) === 0) return { value: value >>> 0, bytes: index + 1 };
        }
        return null;
    },
    readMinecraftStatus: function (buffer) {
        // Read the Minecraft server status from a Buffer and return true if the server is online, false if it's offline, or undefined if the data is incomplete.
        const packetLength = this.readVarInt(buffer, 0);
        if (packetLength === undefined) return undefined;
        if (packetLength === null || packetLength.value > 1048576) return false;

        const packetStart = packetLength.bytes;
        const packetEnd = packetStart + packetLength.value;
        if (buffer.length < packetEnd) return undefined;

        const packetId = this.readVarInt(buffer, packetStart);
        if (!packetId || packetId.value !== 0) return false;

        const jsonLength = this.readVarInt(buffer, packetStart + packetId.bytes);// Read the length of the JSON data
        if (!jsonLength) return false;

        const jsonStart = packetStart + packetId.bytes + jsonLength.bytes;
        if (jsonStart + jsonLength.value > packetEnd) return false;

        try {// Parse the JSON data and check if it contains the expected properties
            const status = JSON.parse(buffer.toString('utf8', jsonStart, jsonStart + jsonLength.value));
            return Boolean(status && typeof status === 'object' && status.version && status.players);
        } catch {
            return false;
        }
    },
    checkMinecraftServer: function () {
        // Check if the Minecraft server is online by connecting to it and reading its status.
        if (!Number.isInteger(minecraftPort) || minecraftPort < 1 || minecraftPort > 65535) {
            return Promise.resolve(false);
        }

        return new Promise((resolve) => {// Create a TCP connection to the Minecraft server and handle the response
            const socket = net.createConnection({ host: minecraftHost, port: minecraftPort });// Create a TCP connection to the Minecraft server
            let response = Buffer.alloc(0);
            let finished = false;

            const finish = (online) => {// Finish the check and resolve the promise with the result
                if (finished) return;
                finished = true;
                socket.destroy();
                resolve(online);
            };

            socket.setTimeout(2000);
            socket.once('connect', () => {// Send a handshake packet to the Minecraft server to request its status
                const address = Buffer.from(minecraftHost, 'utf8');// Convert the server address to a Buffer
                const handshake = Buffer.concat([// Construct the handshake packet with the server address and port
                    this.encodeVarInt(0),
                    this.encodeVarInt(767),
                    this.encodeVarInt(address.length),
                    address,
                    Buffer.from([minecraftPort >> 8, minecraftPort & 0xff]),
                    this.encodeVarInt(1)
                ]);
                socket.write(Buffer.concat([
                    this.encodeVarInt(handshake.length),
                    handshake,
                    Buffer.from([1, 0])
                ]));
            });
            socket.on('data', (chunk) => {// Read the response from the Minecraft server and check if it contains the expected status
                response = Buffer.concat([response, chunk]);
                const status = this.readMinecraftStatus(response);
                if (status !== undefined) finish(status);
            });
            socket.once('timeout', () => finish(false));
            socket.once('error', () => finish(false));
            socket.once('close', () => finish(false));
        });
    }
}



async function notfoundpage(response, url) {
    //404 page goes here

    //placeholder
    response.writeHead(404);
    response.end();
    //response.write('404 ', url, 'not found');
    //console.error('404 not found: ', url);
}

async function writeresponce(response, filepath) {//for files in responses
    try {
        fs.readFile(filepath, function (err, databuffer) {
            if (err) {
                response.writeHead(404);//not okay
                console.error(err);
            } else {
                response.writeHead(200);//200 ok
                response.write(databuffer);
            }
            response.end();
        })
    } catch (error) {
        console.log(error)
    }
}

const server = http.createServer(function (request, response) {///Create server

    console.log('requested Url: ', request.url);

    response.setHeader('Acess-Control-Allow-Origin', '*');//allow access control from client, this will automatically handle most media files

    switch (request.url) {//switching requests is old, its better to use express.js

        case '/api/server-status':
            if (request.method !== 'GET') {
                response.writeHead(405, { 'Content-type': 'application/json', 'Allow': 'GET' });
                response.end(JSON.stringify({ error: 'Method not allowed' }));
                break;
            }

            minecraftServerStatusEngine.checkMinecraftServer().then((online) => {
                response.writeHead(200, {
                    'Content-type': 'application/json',
                    'Cache-Control': 'no-store'
                });
                response.end(JSON.stringify({ online }));
            });
            break;

        case '/': case '/index.html':

            try {
                fs.readFile('./www/index.html', function (err, databuffer) {
                    if (err) {
                        response.writeHead(404);//not okay
                        console.error(err);
                    } else {
                        response.writeHead(200, { 'Content-type': 'text/html' });//200 == ok
                        response.write(databuffer);
                    }
                    response.end();
                })
            } catch (error) {
                console.log(error)
            }
            break;

        //A test get
        case '/get/test':

            try {
                console.log('test get from server');
                response.writeHead(200, { 'Content-type': 'application/json' });
                response.end(JSON.stringify({ test: 'Server is okay' }))
            } catch (error) {
                console.log('Catastrophy on test get: ', err)
            }

            break;

        case '/post/test'://A test post

            console.log('test post to server');
            request.on('data', function (data) {
                console.log('Posted: ', JSON.parse(data))
                response.end()
            });

            break;

        default:

            //These need to be handled manually
            if (request.url.indexOf('.css') != -1) {//requestuested url is a css file
                response.setHeader('Content-type', 'text/css');//Set the header to css, so the client will expects a css document
            } else if (request.url.indexOf('.js') != -1) { //requestuested url is a js file
                response.setHeader('Content-type', 'application/javascript');//Set the header to javascript, so the client will expects a javascript document
            } else if (request.url.indexOf('.html') != -1) {//requestuested url is a html file
                response.setHeader('Content-type', 'text/html');//Set the header to html, so the client will expects a html document
            } else {
                //media handled automatically
            }
            writeresponce(response, request.url.replace('/', 'www/'));
    }

})

server.listen(port, function (err) {//Listen to a port with server

    if (err) {
        console.error(err);
    } else {
        console.log('Listening on port: ', port);
    }

})
