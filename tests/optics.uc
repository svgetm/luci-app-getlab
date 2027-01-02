import { readfile } from 'fs';
let source = replace(readfile('modules/getlab-core/root/usr/share/ucode/getlab/hardware.uc'), /export function /g, 'function ') +
    replace(readfile('modules/getlab-core/root/usr/share/rpcd/ucode/getlab-core'), /import .* from 'getlab.hardware';/, '');
source = replace(source, /let machine = .*;/, "let machine = 'test';");
let fake = 'return function(mkstemp,system) { let access=()=>true, uname=()=>null, statvfs=()=>null;';
source = replace(replace(source, /import .* from 'luci.core';/, ''), /import .* from 'fs';/, fake);
source = replace(source, 'physicalPorts().result', "['wan','-v','bad;name','other','fiber']");
let calls = 0;
let output;
let api = loadstring(source + '\n};')()(
 () => ({fileno:()=>5, read:()=>output, close:()=>null}),
 args=>{
    let cmd = join(' ', slice(args,5)) + ' ';
    cmd = ' ' + cmd;
    let proc = (()=>{
    calls++;
    assert(match(cmd, / -m (wan|other|fiber) /));
    if (index(cmd, '--json') >= 0)
        return {
            read: () => index(cmd, 'fiber') >= 0 ?
                '[{"laser_rx_power":{"low_warning_threshold":0.01,"high_alarm_threshold":false},"laser_output_power":{"low_alarm_threshold":1}}]' : 'invalid',
            close: () => 0
        };
    return {
        read: () => ' Laser rx power low warning threshold : 0.01 mW / -20.00 dBm\nLaser output power high warning threshold : 3.1623 mW / 5 dBm\nLaser output power low alarm threshold : 0 mW\nLaser rx power high alarm : On',
        close: () => index(cmd, 'other') >= 0 ? 1 : 0
    };
    })();
    output = proc.read();
    return proc.close();
});
let r = api.getlab.opticalThresholds.call().result;
assert(calls == 5 && length(r) == 2, sprintf('%J',r));
assert(r.wan.rx_power_mw.low_warning == 0.01 && r.wan.tx_power_mw.high_warning == 3.1623);
assert(length(r.wan.tx_power_mw) == 1 && length(r.wan.rx_power_mw) == 1);
assert(r.fiber.rx_power_mw.low_warning == 0.01 && r.fiber.tx_power_mw.low_alarm == 1);
assert(length(r.fiber.rx_power_mw) == 1);
print('Optical threshold parser verified\n');
