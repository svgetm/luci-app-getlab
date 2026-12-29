'use strict';

import { lsdir, realpath, readfile, access, mkstemp, popen } from 'fs';

// Use fixed BusyBox commands only. No path or command comes from ubus.
function output(command) {
    let pipe = popen(command, 'r');
    if (!pipe) return '';
    let text = pipe.read('all');
    return pipe.close() == 0 ? trim(text ?? '') : '';
}

let machine = output('uname -m');
function diskStats(path) {
    let text = output(path == '/' ? 'df -Pk /' : 'df -Pk /overlay');
    let fields = split(split(text, '\n')[-1], /[ \t]+/);
    if (length(fields) < 6 || !match(fields[-5], /^[0-9]+$/) || !match(fields[-4], /^[0-9]+$/)) return null;
    return { blocks: int(fields[-5]), bfree: int(fields[-5])-int(fields[-4]), frsize:1024 };
}

function number(path) {
    let v = trim(readfile(path) ?? '');
    return match(v, /^-?[0-9]+$/) ? int(v) : null;
}

// Older fs.popen only accepts shell strings. Keep the redirection constant,
// pass every argument separately, and capture stdout in an anonymous file.
function ethtool(name, mode) {
    if (!match(name, /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/) || length(name) > 15 ||
        !access('/usr/sbin/ethtool')) return '';
    let file = mkstemp();
    if (!file) return '';
    let args = ['/bin/sh', '-c', 'fd=$1; shift; export LC_ALL=C; exec /usr/sbin/ethtool "$@" 2>/dev/null > /proc/$PPID/fd/$fd', 'getlab', '' + file.fileno()];
    if (mode == 'json') push(args, '--json');
    if (mode != 'port') push(args, '-m');
    push(args, name);
    let status = system(args, 1500);
    let text = status == 0 ? file.read('all') : '';
    file.close();
    return text ?? '';
}

function portType(text) {
    let port = match(lc(text), /(^|\n)[ \t]*port:[ \t]*([^\n]+)/);
    let value = port ? trim(port[2]) : '';
    return value == 'twisted pair' ? 'rj45' : value == 'fibre' ? 'fibre' : null;
}

let portCache = {};
export function physicalPorts() {
    let ports = [], connectors = {}, indices = {}, conduits = {};
    for (let name in (lsdir('/sys/class/net') ?? [])) {
        let path = realpath('/sys/class/net/' + name);
        if (!path || index(path, '/sys/devices/') != 0 ||
            index(path, '/sys/devices/virtual/') == 0)
            continue;

        // Include DSA user ports even when their iflink points to a CPU port.
        if (trim(readfile(path + '/type') ?? '') != '1' ||
            access(path + '/phy80211') || access(path + '/wireless') ||
            access(path + '/bridge') || access(path + '/tun_flags'))
            continue;

        let event = readfile(path + '/uevent') ?? '';
        if (index(event, 'DEVTYPE=') >= 0 && !match(event, /DEVTYPE=(ethernet|dsa)\n/))
            continue;

        // For DSA user ports Linux reports the conduit ifindex in iflink.
        let idx = number(path + '/ifindex');
        indices[name] = idx;
        if (match(event, /(^|\n)DEVTYPE=dsa(\n|$)/)) {
            let parent = number(path + '/iflink');
            if (idx > 0 && parent > 0 && parent != idx) conduits[parent] = true;
        }
        push(ports, name);
        if (access(path + '/device/of_node/sfp') || access(path + '/of_node/sfp'))
            connectors[name] = 'sfp';
    }
    let result = [];
    for (let name in ports) {
        if (conduits[indices[name]]) {
            delete connectors[name];
            continue;
        }
        push(result, name);
    }
    let next = {};
    for (let name in result) {
        let path = '/sys/class/net/' + name + '/';
        let key = sprintf('%s:%s', indices[name], trim(readfile(path + 'carrier') ?? ''));
        let entry = portCache[name];
        if (!entry || entry.key != key || time() >= entry.until) {
            entry = { key, until: time() + 60, port: portType(ethtool(name, 'port')) };
        }
        next[name] = entry;
        if (entry.port) connectors[name] = entry.port;
    }
    portCache = next;
    return { result, connectors };
}

// Match an SFP hwmon provider to a unique netdev by device-tree phandle.
function sensorInterface(parent) {
    if (!parent) return null;
    let names = lsdir(parent + '/net') ?? [];
    if (length(names) == 1) return names[0];
    let handle = readfile(parent + '/of_node/phandle');
    if (length(handle) != 4) return null;
    let found = null;
    for (let name in (lsdir('/sys/class/net') ?? [])) {
        let base = '/sys/class/net/' + name;
        let ref = readfile(base + '/of_node/sfp') ?? readfile(base + '/device/of_node/sfp');
        if (ref !== handle) continue;
        if (found != null) return null;
        found = name;
    }
    return found;
}

export function sensors() {
    let rows = [];
    for (let root in ['/sys/class/hwmon/', '/sys/class/thermal/']) {
        for (let dir in (lsdir(root) ?? [])) {
            if (!match(dir, /^(hwmon[0-9]+|thermal_zone[0-9]+)$/)) continue;
            let path = root + dir + '/';
            let thermal = index(dir, 'thermal') == 0;
            let parent = realpath(path + 'device');
            let zone = thermal ? realpath(path) : parent;
            let chip = trim(readfile(path + (thermal ? 'type' : 'name')) ?? dir);
            let iface = match(lc(chip), /^sfp/) ? sensorInterface(parent) : null;
            for (let file in (thermal ? ['temp'] : (lsdir(path) ?? []))) {
                if (!thermal && !match(file, /^((temp|fan)[0-9]+_input|pwm[0-9]+)$/)) continue;
                let v = number(path + file);
                if (v == null) continue;
                let id = split(file, '_')[0];
                let kind = index(id, 'temp') == 0 ? 'temp' : substr(id, 0, 3);
                let label = trim(readfile(path + id + '_label') ?? '');
                push(rows, {
                    zone: zone && match(zone, /\/thermal_zone[0-9]+$/) ? zone : null,
                    iface: iface,
                    id: dir + '/' + file, chip: chip, label: label || (thermal ? '' : id),
                    kind: kind, value: kind == 'temp' ? v / 1000.0 : v,
                    critical: kind == 'temp' ? number(path + id + '_crit') : null
                });
            }
        }
    }
    // hwmon is visited first. Only merge a thermal view of the same zone.
    let unique = [], zones = {};
    for (let row in rows) {
        if (row.zone && row.kind == 'temp') {
            if (index(row.id, 'thermal_zone') == 0 && zones[row.zone]) {
                zones[row.zone].alias = row.chip + ' · ' + row.id;
                continue;
            }
            zones[row.zone] = row;
        }
        push(unique, row);
    }
    return unique;
}

function storage() {
    let mounts = {};
    for (let line in split(readfile('/proc/mounts') ?? '', '\n')) {
        let f = split(line, ' ');
        if (f[1] == '/' || f[1] == '/overlay') mounts[f[1]] = f;
    }
    for (let path in ['/overlay', '/']) {
        let f = mounts[path];
        if (!f || !match(f[3], /(^|,)rw(,|$)/)) continue;
        if (match(f[2], /^(tmpfs|ramfs|rootfs|squashfs|erofs|overlay|overlayfs)$/)) continue;
        let st = diskStats(path);
        if (st?.blocks > 0) {
            let unit = st.frsize || st.bsize;
            return { path: path, total: st.blocks * unit, free: st.bfree * unit };
        }
    }
    return null;
}

export function metrics() {
    let cpu = [], cores = 0;
    for (let line in split(readfile('/proc/stat') ?? '', '\n')) {
        if (match(line, /^cpu /)) {
            let fields = split(line, / +/);
            for (let i = 1; i <= 8 && i < length(fields); i++) push(cpu, int(fields[i]));
        }
        else if (match(line, /^cpu[0-9]+ /)) cores++;
        else break;
    }
    let mem = match(readfile('/proc/meminfo') ?? '', /MemAvailable:[ \t]+([0-9]+)/);
    return { arch: machine, cpu: cpu, cores: cores, available: mem ? int(mem[1]) * 1024 : null,
        storage: storage(), sensors: sensors() };
}

function moduleDump(name, asJson) {
    return ethtool(name, asJson ? 'json' : 'module');
}

function jsonThresholds(text) {
    let values = {}, data;
    if (!text) return values;
    try { data = json(text); } catch (e) { return values; }
    if (type(data) == 'array') data = data[0];
    if (type(data) != 'object') return values;
    for (let field in ['laser_rx_power', 'laser_output_power', 'laser_tx_power']) {
        let key = field == 'laser_rx_power' ? 'rx_power_mw' : 'tx_power_mw';
        if (type(data[field]) != 'object') continue;
        for (let limit in ['low_alarm', 'low_warning', 'high_warning', 'high_alarm']) {
            let v = data[field][limit + '_threshold'];
            if ((type(v) == 'double' || type(v) == 'int') && v > 0) {
                values[key] ??= {};
                values[key][limit] = v;
            }
        }
    }
    return values;
}

export function opticalThresholds() {
    let result = {};
    if (!access('/usr/sbin/ethtool')) return { result };
    for (let name in physicalPorts().result) {
        let values = jsonThresholds(moduleDump(name, true));
        if (length(values)) {
            result[name] = values;
            continue;
        }
        // Older ethtool versions print mW followed by rounded dBm.
        let text = moduleDump(name, false);
        for (let line in split(text, '\n')) {
            let m = match(lc(trim(line)), /^laser (rx|tx|output) power (low|high) (alarm|warning) threshold[ \t]*:[ \t]*([0-9]+(\.[0-9]+)?)[ \t]+mw([ \t]|$)/);
            if (!m || !(+m[4] > 0)) continue;
            let key = m[1] == 'rx' ? 'rx_power_mw' : 'tx_power_mw';
            values[key] ??= {};
            values[key][m[2] + '_' + m[3]] = +m[4];
        }
        if (length(values)) result[name] = values;
    }
    return { result };
}
