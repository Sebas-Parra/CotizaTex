package ec.edu.espe.cotizatex.auth;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class Ms2AuthApplication {
    public static void main(String[] args) {
        SpringApplication.run(Ms2AuthApplication.class, args);
    }
}
