// Run from the repository root with ucode and the fs module.
import { readfile } from 'fs';
let source = readfile('root/usr/share/rpcd/ucode/getlab');
let devices = {
    arbitrary: {}, switchPort: { event: 'DEVTYPE=dsa\n' },
    vlan: { event: 'DEVTYPE=vlan\n' }, wifi: { flag: 'phy80211' },
    bridge: { flag: 'bridge' }, tap: { flag: 'tun_flags' },
    other: { type: '512' }, tunnel: { virtual: true }, veth: { virtual: true }
};
function realpath(path) {
    let name = split(path, '/')[-1];
    return '/sys/devices/' + (devices[name].virtual ? 'virtual/' : 'pci/') + name;
}
function read(path) {
    let parts = split(path, '/');
    let dev = devices[parts[-2]];
    if (parts[-1] == 'ifindex' || parts[-1] == 'iflink') return dev[parts[-1]];
    return parts[-1] == 'type' ? (dev.type ?? '1') : (dev.event ?? '');
}
function exists(path) {
    let parts = split(path, '/');
    if (parts[-1] == 'sfp') return devices[parts[-4]]?.sfp;
    return devices[parts[-2]]?.flag == parts[-1];
}
let mock = 'let popen=()=>null; return function(lsdir, realpath, readfile, access) { let statvfs = () => null, uname = () => ({});';
let run = loadstring(replace(replace(source, /import .* from 'luci.core';/, ''), /import .* from 'fs';/, mock) + '\n};')();
let api = run(() => keys(devices), realpath, read, exists);
let names = sort(api.getlab.physicalPorts.call().result);
assert(join(',', names) == 'arbitrary,switchPort', sprintf('%J', names));
devices = {
    eth2: { ifindex:'5', sfp:true }, eth0: { ifindex:'2', iflink:'5' },
    userA: { event:'DEVTYPE=dsa\n', ifindex:'7', iflink:'5' },
    userB: { event:'DEVTYPE=dsa\n', ifindex:'8', iflink:'5', sfp:true },
    other: { event:'DEVTYPE=dsa\n', ifindex:'9', iflink:'9' }
};
let ports = api.getlab.physicalPorts.call();
assert(join(',',sort(ports.result)) == 'eth0,other,userA,userB', sprintf('%J',ports));
assert(ports.connectors.userB == 'sfp' && !ports.connectors.eth2);
devices = { eth0:{ifindex:'2',iflink:'3'}, eth1:{ifindex:'3'} };
assert(join(',',sort(api.getlab.physicalPorts.call().result)) == 'eth0,eth1');
print('Physical port filters verified\n');
