process.env.TSX_DISABLE_CACHE = '1';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import dgram from 'node:dgram';
const blocked = () => { throw Error('OFFLINE_BOUNDARY'); };
globalThis.fetch = blocked;
net.Socket.prototype.connect = blocked;
net.Server.prototype.listen = blocked;
http.request = http.get = https.request = https.get = blocked;
dgram.Socket.prototype.bind = dgram.Socket.prototype.connect = dgram.Socket.prototype.send = blocked;

