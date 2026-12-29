// Feed fixed kernel snapshots to the actual rpcd module with no host FS access.
import { readfile } from 'fs';
let source = readfile('root/usr/share/rpcd/ucode/getlab');
let fake = 'return function(lsdir,readfile,statvfs) { let access=()=>false, realpath=()=>null, uname=()=>({machine:"test"});';
source = replace(source, 'return { getlab:', 'return { sensorInterface, getlab:');
let build = loadstring(replace(replace(source, /import .* from 'luci.core';/, ''), /import .* from 'fs';/, fake) + '\n};')();
let files = {
 '/proc/stat': 'cpu  1 2 3 4 5 6 7 8 9 10\ncpu0 1\ncpu1 2\nintr 1\n',
 '/proc/meminfo': 'MemTotal: 1024 kB\nMemAvailable:  531 kB\n',
 '/proc/mounts': 'overlayfs / overlay rw 0 0\ntmpfs /tmp tmpfs rw 0 0\n/dev/test /overlay ext4 rw 0 0\n',
 '/sys/class/hwmon/hwmon73/name': 'PHY',
 '/sys/class/hwmon/hwmon73/temp3_input': '59400',
 '/sys/class/hwmon/hwmon73/pwm9': '160',
 '/sys/class/hwmon/hwmon73/fan8_input': '1425',
 '/sys/class/thermal/thermal_zone21/type': 'cpu',
 '/sys/class/thermal/thermal_zone21/temp': '47600'
};
let dirs = {
 '/sys/class/hwmon/': ['hwmon73'],
 '/sys/class/hwmon/hwmon73/': ['temp3_input','pwm9','fan8_input','pwm9_enable','temp5_input'],
 '/sys/class/thermal/': ['thermal_zone21']
};
let call = build(p=>dirs[p], p=>files[p], p=>({blocks:30,bfree:10,frsize:1024})).getlab.metrics.call;
let m = call();
assert(m.cores == 2 && length(m.cpu) == 8 && m.cpu[7] == 8);
assert(m.available == 531*1024);
assert(m.storage.path == '/overlay' && m.storage.total == 30720 && m.storage.free == 10240);
assert(length(m.sensors) == 4 && m.sensors[0].value == 59.4 && m.sensors[3].value == 47.6, sprintf('%J',m.sensors));
assert(m.sensors[1].kind == 'pwm' && m.sensors[2].kind == 'fan');
files['/proc/mounts'] = '/dev/root / ext4 rw 0 0\ntmpfs /tmp tmpfs rw 0 0\n';
assert(call().storage.path == '/');
files['/proc/mounts'] = 'overlayfs / overlay rw 0 0\ntmpfs /overlay tmpfs rw 0 0\n';
dirs = {};
assert(call().storage == null && !length(call().sensors));
let owner = build(p=>p=='/sys/class/net'?['fiber']:[], p=>p=='/chip/of_node/phandle'||p=='/sys/class/net/fiber/of_node/sfp'?'abcd':null, ()=>null);
assert(owner.sensorInterface('/chip') == 'fiber');
assert(owner.sensorInterface('/missing') == null);
print('Kernel metrics verified\n');
