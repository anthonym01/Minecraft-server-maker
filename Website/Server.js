
const http = require('http');
const fs = require('fs');
const net = require('net');

const port = 8082;//testing port
const minecraftPort = Number(process.env.MINECRAFT_SERVER_PORT || 25565);

function encodeVarInt(value) {
    const bytes = [];
    do {
        let byte = value & 0x7f;
        value >>>= 7;
        if (value !== 0) byte |= 0x80;
        bytes.push(byte);
    } while (value !== 0);
    return Buffer.from(bytes);
}

function readVarInt(buffer, offset) {
    let value = 0;
    for (let index = 0; index < 5; index++) {
        if (offset + index >= buffer.length) return undefined;
        const byte = buffer[offset + index];
        value |= (byte & 0x7f) << (index * 7);
        if ((byte & 0x80) === 0) return { value: value >>> 0, bytes: index + 1 };
    }
    return null;
}

function readMinecraftStatus(buffer) {
    const packetLength = readVarInt(buffer, 0);
    if (packetLength === undefined) return undefined;
    if (packetLength === null || packetLength.value > 1048576) return false;

    const packetStart = packetLength.bytes;
    const packetEnd = packetStart + packetLength.value;
    if (buffer.length < packetEnd) return undefined;

    const packetId = readVarInt(buffer, packetStart);
    if (!packetId || packetId.value !== 0) return false;

    const jsonLength = readVarInt(buffer, packetStart + packetId.bytes);
    if (!jsonLength) return false;

    const jsonStart = packetStart + packetId.bytes + jsonLength.bytes;
    if (jsonStart + jsonLength.value > packetEnd) return false;

    try {
        const status = JSON.parse(buffer.toString('utf8', jsonStart, jsonStart + jsonLength.value));
        return Boolean(status && typeof status === 'object' && status.version && status.players);
    } catch {
        return false;
    }
}

function checkMinecraftServer() {
    if (!Number.isInteger(minecraftPort) || minecraftPort < 1 || minecraftPort > 65535) {
        return Promise.resolve(false);
    }

    return new Promise((resolve) => {
        const socket = net.createConnection({ host: '127.0.0.1', port: minecraftPort });
        let response = Buffer.alloc(0);
        let finished = false;

        const finish = (online) => {
            if (finished) return;
            finished = true;
            socket.destroy();
            resolve(online);
        };

        socket.setTimeout(2000);
        socket.once('connect', () => {
            const address = Buffer.from('localhost', 'utf8');
            const handshake = Buffer.concat([
                encodeVarInt(0),
                encodeVarInt(767),
                encodeVarInt(address.length),
                address,
                Buffer.from([minecraftPort >> 8, minecraftPort & 0xff]),
                encodeVarInt(1)
            ]);
            socket.write(Buffer.concat([
                encodeVarInt(handshake.length),
                handshake,
                Buffer.from([1, 0])
            ]));
        });
        socket.on('data', (chunk) => {
            response = Buffer.concat([response, chunk]);
            const status = readMinecraftStatus(response);
            if (status !== undefined) finish(status);
        });
        socket.once('timeout', () => finish(false));
        socket.once('error', () => finish(false));
        socket.once('close', () => finish(false));
    });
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

            checkMinecraftServer().then((online) => {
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
