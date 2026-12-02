package expo.modules.homeguard;

import com.espressif.provisioning.Session;
import com.espressif.provisioning.listeners.ResponseListener;
import com.espressif.provisioning.security.Security2;
import com.espressif.provisioning.transport.Transport;
import espressif.Constants;
import espressif.Sec2;
import org.junit.Test;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

public class Security2HandshakeTest {
    @Test public void helloHasUsernameAndPublicKey() throws Exception {
        Security2 security = new Security2("qa-user", "PUBLIC-TEST-PASSWORD", 1);
        try {
            espressif.Session.SessionData hello = espressif.Session.SessionData.parseFrom(security.getNextRequestInSession(null));
            assertEquals(espressif.Session.SecSchemeVersion.SecScheme2, hello.getSecVer());
            assertEquals("qa-user", hello.getSec2().getSc0().getClientUsername().toStringUtf8());
            assertFalse(hello.getSec2().getSc0().getClientPubkey().isEmpty());
        } finally { security.destroy(); }
    }

    @Test public void rejectedChallengeReachesListenerAndEndsHandshake() {
        Transport transport = mock(Transport.class);
        byte[] response = espressif.Session.SessionData.newBuilder()
                .setSecVer(espressif.Session.SecSchemeVersion.SecScheme2)
                .setSec2(Sec2.Sec2Payload.newBuilder().setMsg(Sec2.Sec2MsgType.S2Session_Response0)
                        .setSr0(Sec2.S2SessionResp0.newBuilder().setStatus(Constants.Status.InvalidArgument)))
                .build().toByteArray();
        doAnswer(invocation -> {
            ResponseListener reply = invocation.getArgument(2);
            reply.onSuccess(response);
            return null;
        }).when(transport).sendConfigData(anyString(), any(), any());
        Session session = new Session(transport, new Security2("qa-user", "PUBLIC-TEST-PASSWORD", 1));
        Session.SessionListener listener = mock(Session.SessionListener.class);
        try {
            session.init(null, listener);
            verify(listener).OnSessionEstablishFailed(isA(SecurityException.class));
            verify(listener, never()).OnSessionEstablished();
            assertFalse(session.isEstablished());
        } finally { session.destroy(); }
    }
}
