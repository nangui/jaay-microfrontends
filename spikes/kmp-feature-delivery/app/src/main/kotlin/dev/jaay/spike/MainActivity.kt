package dev.jaay.spike

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.google.android.play.core.splitinstall.SplitInstallManagerFactory
import com.google.android.play.core.splitinstall.SplitInstallRequest
import com.google.android.play.core.splitinstall.SplitInstallStateUpdatedListener
import com.google.android.play.core.splitinstall.model.SplitInstallSessionStatus

private const val MODULE = "credit"

class MainActivity : ComponentActivity() {
    private val manager by lazy { SplitInstallManagerFactory.create(this) }
    private var status by mutableStateOf("Module non installé")

    private val listener = SplitInstallStateUpdatedListener { state ->
        status = when (state.status()) {
            SplitInstallSessionStatus.DOWNLOADING -> "Téléchargement…"
            SplitInstallSessionStatus.INSTALLING -> "Installation…"
            SplitInstallSessionStatus.INSTALLED -> "Installé".also { openCredit() }
            SplitInstallSessionStatus.FAILED -> "Échec (code ${state.errorCode()})"
            else -> "État ${state.status()}"
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (MODULE in manager.installedModules) status = "Déjà installé"
        setContent {
            MaterialTheme {
                Column(Modifier.fillMaxSize().safeDrawingPadding().padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Text("Hôte Jaay (KMP)", style = MaterialTheme.typography.headlineMedium)
                    Text("Modules installés : ${manager.installedModules.sorted()}")
                    Text(status)
                    Button(onClick = ::installOrOpen) { Text("Ouvrir Crédit client") }
                }
            }
        }
    }

    override fun onResume() { super.onResume(); manager.registerListener(listener) }
    override fun onPause() { manager.unregisterListener(listener); super.onPause() }

    private fun installOrOpen() {
        if (MODULE in manager.installedModules) return openCredit()
        status = "Demande d'installation…"
        manager.startInstall(SplitInstallRequest.newBuilder().addModule(MODULE).build())
            .addOnFailureListener { status = "Échec : ${it.message}" }
    }

    private fun openCredit() {
        startActivity(Intent().setClassName(packageName, "dev.jaay.spike.credit.CreditActivity"))
    }
}
