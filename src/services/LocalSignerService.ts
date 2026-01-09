import { exec } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { logger } from '../utils/logger';
import { config } from '../config';

export class LocalSignerService {

    /**
     * Tries to find the signer wizard EXE.
     */
    public async findExePath(): Promise<string | null> {
        const home = os.homedir();
        const searchPaths = [
            config.signer.exePath, // Priority: Config/Env
            path.join(home, 'Desktop', 'ImzalamaSihirbazi.exe'),
            path.join(home, 'Desktop', 'imzalamasihirbazı.exe'),
            'C:\\Program Files\\İmzalama Sihirbazı\\ImzalamaSihirbazi.exe'
        ];

        for (const p of searchPaths) {
            if (p && fs.existsSync(p)) {
                logger.debug(`Verified Signer Wizard path: ${p}`);
                return p;
            }
        }

        return null;
    }

    /**
     * Launches the application and automates login using PowerShell.
     * @param vkn VKN or TCKN
     */
    public async autoLogin(vkn: string): Promise<boolean> {
        const exePath = await this.findExePath();
        if (!exePath) {
            logger.warn('Signer Wizard EXE not found in configured or common paths. Skipping auto-login.');
            return false;
        }

        const password = vkn.substring(0, 2) + vkn.substring(vkn.length - 2);
        logger.info(`Attempting auto-login for ${vkn}...`);

        // We'll use a Command string instead of a file to avoid encoding issues with the .ps1 file
        // Or write with BOM. Let's try the Command string approach for the launch part first.
        // The GUI automation PART still needs to be careful.

        const psCommand = `
Add-Type -AssemblyName System.Windows.Forms
$exePath = "${exePath}"

# Robust launch check
$procName = "ImzalamaSihirbazi"
$process = Get-Process $procName -ErrorAction SilentlyContinue
if (!$process) {
    Write-Host "Starting process: $exePath"
    Start-Process -FilePath $exePath
    Start-Sleep -Seconds 8
}

$wshell = New-Object -ComObject WScript.Shell
# Try multiple titles due to Turkish characters
$titles = @("İmzalama Sihirbazı", "ImzalamaSihirbazi", "İmzalama")
$success = $false

foreach ($title in $titles) {
    if ($wshell.AppActivate($title)) {
        $success = $true
        break
    }
}

if ($success) {
    Start-Sleep -Milliseconds 1200
    [System.Windows.Forms.SendKeys]::SendWait("${vkn}")
    [System.Windows.Forms.SendKeys]::SendWait("{TAB}")
    Start-Sleep -Milliseconds 600
    [System.Windows.Forms.SendKeys]::SendWait("${password}")
    [System.Windows.Forms.SendKeys]::SendWait("{ENTER}")
    exit 0
} else {
    exit 1
}
`;

        // To handle Turkish characters in Node -> PowerShell execution, 
        // we should ideally use a file with UTF8+BOM or base64 encoded command.
        const encodedCommand = Buffer.from(psCommand, 'utf16le').toString('base64');

        return new Promise((resolve) => {
            // Using -EncodedCommand is the most robust way for Turkish characters
            const cmd = `powershell -NoProfile -NonInteractive -EncodedCommand ${encodedCommand}`;

            exec(cmd, { env: { ...process.env } }, (error, stdout, stderr) => {
                if (error) {
                    logger.error(`PowerShell Auto-Login Error: ${stderr || error.message}`);
                    resolve(false);
                } else {
                    logger.info('Signer Wizard login sequence completed.');
                    resolve(true);
                }
            });
        });
    }
}
